// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
	site: 'https://tulparlang.dev',
	// The Turkish game lives at /tr/oyun/; the sidebar's localized link lands here.
	redirects: { '/tr/play/': '/tr/oyun/' },
	integrations: [
		starlight({
			title: {
				en: 'Tulpar Language',
				tr: 'Tulpar Dili',
			},
			favicon: '/favicon.svg',

			customCss: ['./src/styles/custom.css', './src/styles/landing.css'],
			logo: {
				src: './src/assets/icon.png',
			},
			lastUpdated: true,
			editLink: {
				baseUrl: 'https://github.com/hamer1818/tulpar-lang-web/edit/master/',
			},
			social: [
				{ icon: 'github', label: 'GitHub', href: 'https://github.com/hamer1818/TulparLang' },
			],
			components: {
				Head: './src/components/Head.astro',
				PageTitle: './src/components/PageTitle.astro',
			},
			// PNG fallback for browsers that don't render SVG favicons, plus
			// sitewide OG/Twitter card defaults (Starlight merges page-level
			// `head` frontmatter on top of this, so individual pages can still
			// override title/description/image).
			head: [
				{ tag: 'link', attrs: { rel: 'icon', href: '/icon.png', type: 'image/png' } },
				{ tag: 'meta', attrs: { property: 'og:type', content: 'website' } },
				{ tag: 'meta', attrs: { property: 'og:site_name', content: 'Tulpar Language' } },
				{ tag: 'meta', attrs: { property: 'og:image', content: 'https://tulparlang.dev/og-image.png' } },
				{ tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
				{ tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
				{ tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
				{ tag: 'meta', attrs: { name: 'twitter:image', content: 'https://tulparlang.dev/og-image.png' } },
			],
			defaultLocale: 'root',
			locales: {
				root: {
					label: 'English',
					lang: 'en',
				},
				tr: {
					label: 'Türkçe',
					lang: 'tr',
				},
			},
			expressiveCode: {
				themes: ['dracula', 'github-light'],
				styleOverrides: {
                    frames: {
                        // Terminal başlığı görünümü
                        frameBoxShadowCssValue: '0 0 20px rgba(0, 229, 255, 0.15)',
                        editorActiveTabBackground: 'rgba(0, 229, 255, 0.1)',
                        editorActiveTabBorderColor: '#00e5ff',
                    }
                },
				shiki: {
					langAlias: {
						tulpar: 'c',
					},
				},
			},
			sidebar: [
				{
					label: 'Introduction',
					translations: { tr: 'Giriş' },
					items: [
						{ label: 'Getting Started', translations: { tr: 'Başlarken' }, slug: 'intro/getting-started' },
						{ label: 'Installation', translations: { tr: 'Kurulum' }, slug: 'intro/installation' },
						// Starlight prefixes the locale, so Turkish gets /tr/play/, redirected below.
						{ label: 'Yazıt Yolu (game)', translations: { tr: 'Yazıt Yolu (oyun)' }, link: '/play/', badge: { text: { en: 'New', tr: 'Yeni' }, variant: 'tip' } },
						{ label: 'FAQ', translations: { tr: 'Sıkça Sorulan Sorular' }, slug: 'faq' },
					],
				},
				{
					label: 'Language Guide',
					translations: { tr: 'Dil Rehberi' },
					items: [
						{ label: 'Syntax & Variables', translations: { tr: 'Sözdizimi ve Değişkenler' }, slug: 'guide/syntax' },
						{ label: 'Control Flow', translations: { tr: 'Kontrol Akışı' }, slug: 'guide/control-flow' },
						{ label: 'Functions', translations: { tr: 'Fonksiyonlar' }, slug: 'guide/functions' },
						{ label: 'Arrays & JSON', translations: { tr: 'Diziler ve JSON' }, slug: 'guide/arrays-json' },
						{ label: 'Structs & Methods', translations: { tr: 'Yapılar ve Yöntemler' }, slug: 'guide/structs' },
						{ label: 'Enums, Tuples & Generics', translations: { tr: 'Enum, Tuple ve Jenerikler' }, slug: 'guide/enums-generics' },
						{ label: 'Modules & Imports', translations: { tr: 'Modüller ve İçe Aktarma' }, slug: 'guide/modules' },
						{ label: 'Error Handling & Result', translations: { tr: 'Hata Yönetimi ve Result' }, slug: 'guide/error-handling' },
						{ label: 'Memory (Arenas)', translations: { tr: 'Bellek (Arenalar)' }, slug: 'guide/memory' },
						{ label: 'Concurrency (Threads)', translations: { tr: 'Eşzamanlılık (Thread\'ler)' }, slug: 'guide/concurrency' },
						{ label: 'Async / Await', translations: { tr: 'Async / Await' }, slug: 'guide/async' },
						{ label: 'Tulpar vs C', translations: { tr: 'Tulpar ve C Karşılaştırma' }, slug: 'guide/tulpar-vs-c' },
						{ label: 'Tulpar vs Go', translations: { tr: 'Tulpar ve Go Karşılaştırma' }, slug: 'guide/tulpar-vs-go' },
						{ label: 'Tulpar vs Rust', translations: { tr: 'Tulpar ve Rust Karşılaştırma' }, slug: 'guide/tulpar-vs-rust' },
					],
				},
				{
					label: 'Standard Library',
					translations: { tr: 'Standart Kütüphane' },
					items: [
						{ label: 'Built-in Functions', translations: { tr: 'Yerleşik Fonksiyonlar' }, slug: 'stdlib/builtins' },
						{ label: 'Math Functions', translations: { tr: 'Matematik Fonksiyonları' }, slug: 'stdlib/math' },
						{ label: 'String Functions', translations: { tr: 'Metin Fonksiyonları' }, slug: 'stdlib/string' },
						{ label: 'Date & Time', translations: { tr: 'Tarih & Zaman' }, slug: 'stdlib/datetime' },
						{ label: 'File I/O', translations: { tr: 'Dosya İşlemleri' }, slug: 'stdlib/file-io' },
						{ label: 'Network (Sockets)', translations: { tr: 'Ağ (Socket)' }, slug: 'stdlib/network' },
						{ label: 'Database (SQLite)', translations: { tr: 'Veritabanı (SQLite)' }, slug: 'stdlib/database' },
						{ label: 'Testing (lib/test)', translations: { tr: 'Test (lib/test)' }, slug: 'stdlib/testing' },
						{ label: 'Email (smtp)', translations: { tr: 'E-posta (smtp)' }, slug: 'stdlib/smtp' },
					],
				},
				{
					label: 'Ecosystem & Tooling',
					translations: { tr: 'Ekosistem ve Araçlar' },
					items: [
						{ label: 'Package Manager', translations: { tr: 'Paket Yöneticisi' }, slug: 'ecosystem/package-manager' },
						{ label: 'HTTP Server (Wings)', translations: { tr: 'HTTP Sunucusu (Wings)' }, slug: 'ecosystem/http-server' },
						{ label: 'Wings Tutorial', translations: { tr: 'Wings Öğreticisi' }, slug: 'ecosystem/wings-tutorial' },
						{ label: 'Wings Cookbook', translations: { tr: 'Wings Tarif Kitabı' }, slug: 'ecosystem/wings-cookbook' },
						{ label: 'TulparAPI (FastAPI-style)', translations: { tr: 'TulparAPI (FastAPI tarzı)' }, slug: 'ecosystem/tulpar-api' },
						{ label: 'HTTP Client', translations: { tr: 'HTTP İstemcisi' }, slug: 'ecosystem/http-client' },
						{ label: 'ORM (lib/orm)', translations: { tr: 'ORM (lib/orm)' }, slug: 'ecosystem/orm' },
						{ label: 'Tooling — LSP / Formatter / VS Code', translations: { tr: 'Araçlar — LSP / Formatter / VS Code' }, slug: 'ecosystem/tooling' },
						{ label: 'Native Extensions (C FFI)', translations: { tr: 'Yerel Eklentiler (C FFI)' }, slug: 'ecosystem/native-extensions' },
						{ label: 'Build Targets (Web & Android)', translations: { tr: 'Derleme Hedefleri (Web ve Android)' }, slug: 'ecosystem/targets' },
						{ label: 'Debugger (DAP + VS Code F5)', translations: { tr: 'Hata Ayıklayıcı (DAP + VS Code F5)' }, slug: 'ecosystem/debugger' },
						{ label: 'Benchmarks', translations: { tr: 'Benchmark Sonuçları' }, slug: 'ecosystem/benchmarks' },
					],
				},
				{
					label: 'Reference',
					translations: { tr: 'Referans' },
					items: [
						{ label: "Language Reference", translations: { tr: "Dil Referansı" }, slug: "reference/language" },
						{ label: 'CLI Reference', translations: { tr: 'CLI Referansı' }, slug: 'reference/cli' },
					],
				},
				{
					label: 'Examples',
					translations: { tr: 'Örnekler' },
					items: [
						{ label: 'Basic Examples', translations: { tr: 'Temel Örnekler' }, slug: 'examples/basic' },
						{ label: 'Advanced Examples', translations: { tr: 'İleri Seviye Örnekler' }, slug: 'examples/advanced' },
					],
				},
			],
		}),
		sitemap(),
	],
});
