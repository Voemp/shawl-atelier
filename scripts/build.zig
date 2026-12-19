const std = @import("std");

pub fn build(b: *std.Build) void {
    const bundle = b.option([]const u8, "bundle", "打包脚本生成的资源目录").?;
    const target = b.standardTargetOptions(.{});
    const root = b.createModule(.{
        .root_source_file = b.path("launcher.zig"),
        .target = target,
        .optimize = .ReleaseSmall,
        .strip = true,
    });
    root.addImport("assets", b.createModule(.{
        .root_source_file = .{ .cwd_relative = b.pathJoin(&.{ bundle, "assets.zig" }) },
    }));
    if (target.result.os.tag == .windows) {
        root.addWin32ResourceFile(.{
            .file = .{ .cwd_relative = b.pathJoin(&.{ bundle, "version.rc" }) },
        });
    }
    const exe = b.addExecutable(.{ .name = "shawl-atelier", .root_module = root });
    exe.link_function_sections = true;
    exe.link_data_sections = true;
    exe.link_gc_sections = true;
    b.installArtifact(exe);
}
