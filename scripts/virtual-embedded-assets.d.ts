declare module "virtual:embedded-assets" {
  /** 打包时由 scripts/build-standalone.ts 生成：URL 路径 → 内嵌文件路径。 */
  export const embeddedAssets: Readonly<Record<string, string>>;
}
