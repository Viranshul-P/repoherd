import { defineConfig } from "vitepress";

const pages = [
  { text: "Install", link: "/install" },
  { text: "Configuration", link: "/configuration" },
  { text: "Checks", link: "/checks" },
  { text: "FAQ", link: "/faq" },
  { text: "Contributing", link: "/contributing" },
];

export default defineConfig({
  title: "RepoHerd",
  description:
    "A free GitHub Action that does repository chores by your rules: issue claims, pull request checks and more.",
  lang: "en-US",
  base: "/repoherd/",
  srcDir: "pages",
  cleanUrls: true,
  sitemap: { hostname: "https://viranshul-p.github.io/repoherd/" },
  themeConfig: {
    nav: [{ text: "Install", link: "/install" }],
    sidebar: pages,
    socialLinks: [{ icon: "github", link: "https://github.com/Viranshul-P/repoherd" }],
    search: { provider: "local" },
  },
});
