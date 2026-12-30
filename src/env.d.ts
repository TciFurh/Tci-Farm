declare module '*.css' {
  const url: string;
  export default url;
}

declare module 'virtual:tci-farm-previews' {
  const files: Record<string, string>;
  export default files;
}
