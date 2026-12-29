// موقع ثابت بدون سيرفر، يناسب GitHub Pages. BASE_PATH = اسم المستودع، مثل /fqms
export default {
  output: "export",
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  turbopack: { root: import.meta.dirname },
};
