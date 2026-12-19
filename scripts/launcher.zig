//! 单文件启动器。只向回环地址提供打包时的资源，不接收上传或读取本机目录。
const std = @import("std");
const builtin = @import("builtin");
const assets = @import("assets");
const net = std.net;
const posix = std.posix;
const windows = std.os.windows;
const alloc = std.heap.page_allocator;
const is_windows = builtin.os.tag == .windows;
const backlog = 512;
const text = std.http.Header{ .name = "content-type", .value = "text/plain; charset=utf-8" };

fn eql(left: []const u8, right: []const u8) bool {
    return std.mem.eql(u8, left, right);
}

fn print(file: std.fs.File, comptime fmt: []const u8, args: anytype) void {
    const message = std.fmt.allocPrint(alloc, fmt ++ "\n", args) catch return;
    defer alloc.free(message);
    // 直接向 Windows 控制台写 Unicode，重定向到管道或文件时仍用 UTF-8。
    if (is_windows and file.isTty()) {
        const wide = std.unicode.utf8ToUtf16LeAlloc(alloc, message) catch return;
        defer alloc.free(wide);
        var written: u32 = 0;
        _ = windows.kernel32.WriteConsoleW(file.handle, wide.ptr, @intCast(wide.len), &written, null);
    } else file.writeAll(message) catch {};
}

fn fail(comptime fmt: []const u8, args: anytype) noreturn {
    print(.stderr(), fmt, args);
    std.process.exit(1);
}

fn parsePort(raw: []const u8) u16 {
    const invalid = "端口号必须是 0 到 65535 之间的整数，收到：{s}";
    for (raw) |c| if (!std.ascii.isDigit(c)) fail(invalid, .{raw});
    return std.fmt.parseInt(u16, raw, 10) catch fail(invalid, .{raw});
}

const Options = struct {
    port: ?u16 = null,
    open: bool = true,
    help: bool = false,
    version: bool = false,
};

fn parseArgs() !Options {
    var options: Options = .{};
    var args = try std.process.argsWithAllocator(alloc);
    defer args.deinit();
    _ = args.skip();
    while (args.next()) |arg| {
        if (eql(arg, "--help") or eql(arg, "-h")) {
            options.help = true;
        } else if (eql(arg, "--version") or eql(arg, "-v")) {
            options.version = true;
        } else if (eql(arg, "--no-open")) {
            options.open = false;
        } else if (eql(arg, "--port") or eql(arg, "-p")) {
            options.port = parsePort(args.next() orelse fail("选项 {s} 需要一个端口号。", .{arg}));
        } else if (std.mem.startsWith(u8, arg, "--port=")) {
            options.port = parsePort(arg["--port=".len..]);
        } else fail("未知选项：{s}\n使用 --help 查看可用选项。", .{arg});
    }
    return options;
}

// 先去掉查询串，再像 decodeURIComponent 一样拒绝错误的转义或 UTF-8。
fn decodePath(target: []const u8, buffer: []u8) ?[]const u8 {
    const raw = target[0 .. std.mem.indexOfAny(u8, target, "?#") orelse target.len];
    if (raw.len > buffer.len) return null;
    var i: usize = 0;
    while (std.mem.indexOfScalarPos(u8, raw, i, '%')) |index| {
        if (index + 3 > raw.len or !std.ascii.isHex(raw[index + 1]) or !std.ascii.isHex(raw[index + 2])) return null;
        i = index + 3;
    }
    const path = std.Uri.percentDecodeBackwards(buffer, raw);
    if (!std.unicode.utf8ValidateSlice(path)) return null;
    return if (eql(path, "/")) "/index.html" else path;
}

fn respond(req: *std.http.Server.Request, data: []const u8) !void {
    if (req.head.method != .GET and req.head.method != .HEAD) {
        return req.respond("Method Not Allowed", .{
            .status = .method_not_allowed,
            .keep_alive = false,
            .extra_headers = &.{ text, .{ .name = "allow", .value = "GET, HEAD" } },
        });
    }
    var buffer: [16384]u8 = undefined;
    const path = decodePath(req.head.target, &buffer) orelse
        return req.respond("Bad Request", .{ .status = .bad_request, .extra_headers = &.{text} });
    if (eql(path, assets.ping_path)) {
        return req.respond(assets.ping_token, .{ .extra_headers = &.{
            text, .{ .name = "cache-control", .value = "no-store" },
        } });
    }
    for (&assets.files) |file| {
        if (!eql(path, file.path)) continue;
        const cache = if (std.mem.startsWith(u8, path, "/assets/")) "public, max-age=31536000, immutable" else "no-cache";
        const bytes: []const u8 = if (file.font) assets.fonts else data;
        return req.respond(bytes[file.start..file.end], .{ .extra_headers = &.{
            .{ .name = "content-type", .value = file.mime },
            .{ .name = "cache-control", .value = cache },
            .{ .name = "x-content-type-options", .value = "nosniff" },
        } });
    }
    return req.respond("404 Not Found", .{ .status = .not_found, .extra_headers = &.{text} });
}

// 浏览器会同时打开多个连接，限制空闲等待时间和并发线程数。
var slots = std.Thread.Semaphore{ .permits = 64 };

fn readable(stream: net.Stream, milliseconds: i32) bool {
    var fds = [_]posix.pollfd{.{ .fd = stream.handle, .events = posix.POLL.IN, .revents = 0 }};
    return (posix.poll(&fds, milliseconds) catch return false) > 0;
}

fn serve(stream: net.Stream, data: []const u8) void {
    defer slots.post();
    defer stream.close();
    const timeout = if (is_windows) @as(u32, 10000) else posix.timeval{ .sec = 10, .usec = 0 };
    for ([_]u32{ posix.SO.RCVTIMEO, posix.SO.SNDTIMEO }) |opt| {
        posix.setsockopt(stream.handle, posix.SOL.SOCKET, opt, std.mem.asBytes(&timeout)) catch return;
    }
    var read_buf: [16384]u8 = undefined;
    var write_buf: [1024]u8 = undefined;
    var reader = stream.reader(&read_buf);
    var writer = stream.writer(&write_buf);
    var server = std.http.Server.init(reader.interface(), &writer.interface);
    while (server.reader.state == .ready) {
        // 浏览器会预先连接。空闲和未完成的请求都不能一直占用工作线程。
        const in = reader.interface();
        while (std.mem.indexOf(u8, in.buffered(), "\r\n\r\n") == null) {
            if (in.bufferedLen() == read_buf.len or !readable(stream, 500)) return;
            in.fillMore() catch return;
        }
        var req = server.receiveHead() catch return;
        respond(&req, data) catch return;
    }
}

fn probe(address: net.Address) bool {
    var timer = std.time.Timer.start() catch return false;
    const stream = net.tcpConnectToAddress(address) catch return false;
    defer stream.close();
    stream.writeAll("GET " ++ assets.ping_path ++ " HTTP/1.1\r\nHost: " ++ assets.host ++ "\r\nConnection: close\r\n\r\n") catch return false;
    var buf: [4096]u8 = undefined;
    var reader = stream.reader(&buf);
    const input = reader.interface();
    while (input.bufferedLen() < buf.len) {
        const ms = timer.read() / std.time.ns_per_ms;
        if (ms >= 800 or !readable(stream, @intCast(800 - ms))) break;
        input.fillMore() catch return false;
        if (std.mem.indexOf(u8, input.buffered(), assets.ping_token) != null) return true;
    }
    return false;
}

extern "shell32" fn ShellExecuteW(?*anyopaque, ?[*:0]const u16, [*:0]const u16, ?[*:0]const u16, ?[*:0]const u16, c_int) callconv(.winapi) isize;

fn openBrowser(url: []const u8) void {
    print(.stdout(), "正在浏览器中打开…", .{});
    if (is_windows) {
        const wide = std.unicode.utf8ToUtf16LeAllocZ(alloc, url) catch return;
        defer alloc.free(wide);
        _ = ShellExecuteW(null, null, wide.ptr, null, null, 1);
    } else {
        const command = if (builtin.os.tag == .macos) "open" else "xdg-open";
        var child = std.process.Child.init(&.{ command, url }, alloc);
        child.stdin_behavior = .Ignore;
        child.stdout_behavior = .Ignore;
        child.stderr_behavior = .Ignore;
        child.spawn() catch return;
        for (0..100) |_| {
            if (posix.waitpid(child.id, posix.W.NOHANG).pid != 0) return;
            std.Thread.sleep(50 * std.time.ns_per_ms);
        }
        _ = child.kill() catch {};
    }
}

fn announce(port: u16, existing: bool, open: bool) void {
    var buf: [64]u8 = undefined;
    const url = std.fmt.bufPrint(&buf, "http://" ++ assets.host ++ ":{d}/", .{port}) catch unreachable;
    if (existing) {
        print(.stdout(), assets.name ++ "已经在运行：{s}", .{url});
    } else {
        print(.stdout(), assets.name ++ " v" ++ assets.version ++ " 已就绪：{s}\n页面只在本机提供，所有文件都在浏览器里处理，不会上传。\n关闭此窗口或按 Ctrl+C 即可退出。", .{url});
    }
    if (open) openBrowser(url);
}

fn bind(address: net.Address) !net.Server {
    if (is_windows) return address.listen(.{ .kernel_backlog = backlog });
    // Zig 的 reuse_address 同时启用 SO_REUSEPORT，可能让两个实例共享端口。
    // 仅启用 SO_REUSEADDR，以便进程退出后立即重新绑定处于 TIME_WAIT 的地址。
    const fd = try posix.socket(posix.AF.INET, posix.SOCK.STREAM | posix.SOCK.CLOEXEC, posix.IPPROTO.TCP);
    errdefer posix.close(fd);
    try posix.setsockopt(fd, posix.SOL.SOCKET, posix.SO.REUSEADDR, &std.mem.toBytes(@as(c_int, 1)));
    var len = address.getOsSockLen();
    try posix.bind(fd, &address.any, len);
    try posix.listen(fd, backlog);
    var bound: net.Address = undefined;
    try posix.getsockname(fd, &bound.any, &len);
    return .{ .stream = .{ .handle = fd }, .listen_address = bound };
}

fn listenFailed(err: anyerror) noreturn {
    const detail: []const u8 = switch (err) {
        error.AccessDenied => "没有权限使用该端口。",
        error.AddressNotAvailable => "本机回环地址不可用。",
        error.AddressInUse => "没有可用的端口。",
        error.NetworkSubsystemFailed, error.NetworkDown => "网络服务不可用。",
        else => "请检查本机网络和可用端口。",
    };
    fail("启动本地服务失败：{s}", .{detail});
}

fn listen(options: Options) ?net.Server {
    const port = options.port orelse assets.port;
    const address = net.Address.parseIp4(assets.host, port) catch unreachable;
    return bind(address) catch |err| {
        if (err == error.AddressInUse and probe(address)) {
            announce(port, true, options.open);
            return null;
        }
        if (options.port != null) {
            if (err == error.AddressInUse)
                fail("无法监听端口 {d}：地址已被占用\n请换一个端口（--port <端口>），或省略 --port 让程序自动选择。", .{port});
            listenFailed(err);
        }
        var fallback = address;
        fallback.setPort(0);
        return bind(fallback) catch |e| listenFailed(e);
    };
}

fn onSignal(_: c_int) callconv(.c) void {
    std.process.exit(0);
}

fn onConsoleEvent(_: u32) callconv(.winapi) windows.BOOL {
    std.process.exit(0);
}

fn loadAssets() ![]const u8 {
    const data = try alloc.alloc(u8, assets.size);
    errdefer alloc.free(data);
    var input = std.io.fixedBufferStream(assets.data);
    var decoder = try std.compress.lzma.decompress(alloc, input.reader());
    defer decoder.deinit();
    try decoder.reader().readNoEof(data);
    return data;
}

pub fn main() void {
    const options = parseArgs() catch fail("无法读取命令行参数。", .{});
    if (options.help) return print(.stdout(), "{s}", .{assets.help});
    if (options.version) return print(.stdout(), "shawl-atelier v" ++ assets.version, .{});

    var server = listen(options) orelse return;
    defer server.deinit();
    if (is_windows) {
        _ = windows.kernel32.SetConsoleCtrlHandler(onConsoleEvent, windows.TRUE);
    } else {
        const action = posix.Sigaction{ .handler = .{ .handler = onSignal }, .mask = posix.sigemptyset(), .flags = 0 };
        posix.sigaction(posix.SIG.INT, &action, null);
        posix.sigaction(posix.SIG.TERM, &action, null);
    }

    // 一次解压到内存，所有连接只读共享同一份内容。
    const data = loadAssets() catch fail("前端资源解压失败，请重新运行打包命令。", .{});

    announce(server.listen_address.getPort(), false, options.open);
    while (true) {
        const connection = server.accept() catch |err| switch (err) {
            error.ConnectionAborted => continue,
            else => fail("本地服务无法接受连接，请重新启动。", .{}),
        };
        slots.wait();
        const thread = std.Thread.spawn(.{ .stack_size = 256 * 1024 }, serve, .{ connection.stream, data }) catch {
            slots.post();
            connection.stream.close();
            continue;
        };
        thread.detach();
    }
}
