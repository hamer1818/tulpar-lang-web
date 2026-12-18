// Yazıt Yolu lessons: one inscription stone each, in the order of the docs.
//
// A lesson is solved when the program's output matches `expected` (line by
// line, trailing spaces ignored) and the source passes every `require` check
// (so printing the answer by hand does not count). Every `solution` here was
// run with the compiler (v3.49.1) and with the site's interpreter and prints
// exactly `expected`.

export type Locale = 'en' | 'tr';

export interface Lesson {
	id: string;
	/** Carved on the stone in runes; read out in Latin once solved. */
	inscription: string;
	title: string;
	/** Paragraphs; `code` in backticks. */
	body: string[];
	task: string;
	starter: string;
	expected: string;
	require: { pattern: RegExp; hint: string }[];
	solution: string;
	doc: { href: string; label: string };
}

// A whole word in either language, not part of a longer name.
const word = (alternatives: string) => new RegExp(`(?<![\\p{L}\\p{N}_])(${alternatives})(?![\\p{L}\\p{N}_])`, 'u');
const LOOP = word('for|while|için|icin|iken|tekrar');
const FUNC = 'func|fonk|fonksiyon|işlev|islev';
const RETURN = word('return|döndür|dondur|don|geri_döndür|geri_dondur');
const IF = word('if|eğer|eger');
const TRY = word('try|dene');
const CATCH = word('catch|yakala');
/** `print(name(a))` comes before `print(name(b))`. */
const calls = (name: string, a: number, b: number) =>
	new RegExp(`print\\s*\\(\\s*${name}\\s*\\(\\s*${a}\\s*\\)\\s*\\)[\\s\\S]*print\\s*\\(\\s*${name}\\s*\\(\\s*${b}\\s*\\)\\s*\\)`, 'u');
/** A struct called `name` is declared (`struct`, `type` or `tip`). */
const STRUCT = (name: string) => new RegExp(`(?<![\\p{L}\\p{N}_])(struct|type|tip)\\s+${name}\\s*\\{`, 'u');
/** A function called `name` is declared. */
const declares = (name: string) => new RegExp(`(?<![\\p{L}\\p{N}_])(${FUNC})\\s+${name}\\s*\\(`, 'u');

const tr: Lesson[] = [
	{
		id: 'soz',
		inscription: 'Söz yazıya döndü',
		title: 'İlk söz',
		body: [
			'Her yolculuk bir sözle başlar. Tulpar’da ekrana bir şey yazmak için `print` kullanılır.',
			'Yazılacak metin çift tırnak içinde verilir, satır `;` ile biter: `print("Selam");`',
		],
		task: 'Ekrana tam olarak `Merhaba, Tulpar!` yazdır.',
		starter: '// Kodunu buraya yaz\n',
		expected: 'Merhaba, Tulpar!',
		require: [],
		solution: 'print("Merhaba, Tulpar!");\n',
		doc: { href: '/tr/guide/syntax/', label: 'Sözdizimi' },
	},
	{
		id: 'degisken',
		inscription: 'Dört tulpar sekiz kanat',
		title: 'Değişkenler',
		body: [
			'Bir değeri saklamak için ona bir ad verirsin: `tamsayı tulpar = 4;`',
			'Burada `tamsayı` tipi (İngilizcesi `int`), `tulpar` adı, `4` de değeri. Değişkenlerle `+ - * /` işlemleri yapılır ve sonuç yeni bir değişkene konabilir.',
		],
		task: 'Sürüde 4 tulpar var, her birinin 2 kanadı. Toplam kanat sayısını `toplam` adında bir değişkende hesapla ve yazdır.',
		starter: 'tamsayı tulpar = 4;\ntamsayı kanat = 2;\n\n// toplam kanadı hesapla, sonra yazdır\n',
		expected: '8',
		require: [
			{
				pattern: /(?<![\p{L}\p{N}_])(tulpar\s*\*\s*kanat|kanat\s*\*\s*tulpar)(?![\p{L}\p{N}_])/u,
				hint: 'Sonucu elle yazma: `tulpar` ile `kanat` değişkenlerini `*` ile çarp.',
			},
			{
				pattern: /(?<![\p{L}\p{N}_])toplam\s*=/u,
				hint: 'Sonucu `toplam` adında bir değişkende tut, sonra onu yazdır.',
			},
		],
		solution: 'tamsayı tulpar = 4;\ntamsayı kanat = 2;\ntamsayı toplam = tulpar * kanat;\nprint(toplam);\n',
		doc: { href: '/tr/guide/syntax/', label: 'Sözdizimi' },
	},
	{
		id: 'dongu',
		inscription: 'Yol taş taş sayılır',
		title: 'Döngüler',
		body: [
			'Aynı işi tekrar tekrar yazmak yerine döngü kurarsın. `için (tamsayı i = 1; i <= 3; i++) { … }` gövdeyi `i` 1, 2 ve 3 iken, üç kez çalıştırır.',
			'`"Taş " + i` metinle sayıyı birleştirir. `için` yerine `for` da yazabilirsin; ikisi de aynı koda derlenir.',
		],
		task: 'Yoldaki 5 taşı say: alt alta `Taş 1`, `Taş 2` … `Taş 5` yazdır. Bir döngü kullan.',
		starter: '// 1’den 5’e kadar say\n',
		expected: 'Taş 1\nTaş 2\nTaş 3\nTaş 4\nTaş 5',
		require: [{ pattern: LOOP, hint: 'Beş satırı tek tek yazma: bir döngü kur (`için` ya da `iken`).' }],
		solution: 'için (tamsayı i = 1; i <= 5; i++) {\n    print("Taş " + i);\n}\n',
		doc: { href: '/tr/guide/control-flow/', label: 'Kontrol Akışı' },
	},
	{
		id: 'fonksiyon',
		inscription: 'Bir kez yaz çok kez çağır',
		title: 'Fonksiyonlar',
		body: [
			'Bir işi bir kez yazıp istediğin kadar kullanmak için ona bir ad verirsin: bu bir fonksiyondur. `fonksiyon iki_kat(tamsayı x) { döndür x * 2; }` bir sayı alır, iki katını geri verir.',
			'`iki_kat(5)` diye çağırınca `x` 5 olur ve çağrı 10 değerini alır. `fonksiyon` yerine `func`, `döndür` yerine `return` da yazabilirsin.',
		],
		task: '`kanat_say` adında bir fonksiyon yaz: tulpar sayısını alsın, toplam kanat sayısını döndürsün (her tulparın 2 kanadı var). Alttaki iki satır onu çağırıyor.',
		starter: '// kanat_say fonksiyonunu buraya yaz\n\n\nprint(kanat_say(3));\nprint(kanat_say(7));\n',
		expected: '6\n14',
		require: [
			{ pattern: declares('kanat_say'), hint: '`fonksiyon kanat_say(tamsayı tulpar) { … }` diye bir fonksiyon tanımla.' },
			{ pattern: RETURN, hint: 'Fonksiyon sonucu `döndür` ile geri vermeli.' },
			{ pattern: calls('kanat_say', 3, 7), hint: 'Alttaki iki satırı silme: sonuçları `print(kanat_say(3));` ve `print(kanat_say(7));` yazdırmalı.' },
		],
		solution: 'fonksiyon kanat_say(tamsayı tulpar) {\n    döndür tulpar * 2;\n}\n\nprint(kanat_say(3));\nprint(kanat_say(7));\n',
		doc: { href: '/tr/guide/functions/', label: 'Fonksiyonlar' },
	},
	{
		id: 'dizi',
		inscription: 'Taşlar dizildi yol oldu',
		title: 'Diziler',
		body: [
			'Birçok değeri tek bir adla sırayla tutmak için dizi kullanırsın: `tamsayı[] sayılar = [3, 5, 8];` Sıra 0’dan başlar: `sayılar[0]` 3, `sayılar[2]` 8. `len(sayılar)` eleman sayısını verir.',
			'Dizinin her elemanını sırayla almak için: `için (s içinde sayılar) { … }`. Burada `s` her turda bir sonraki eleman olur.',
		],
		task: 'Yolun dört bölümünün uzunlukları `yollar` dizisinde. Bir döngüyle hepsini `toplam`a ekle ve toplamı yazdır.',
		starter: 'tamsayı[] yollar = [12, 7, 30, 5];\ntamsayı toplam = 0;\n\n// her bölümü toplama ekle, sonra toplamı yazdır\n',
		expected: '54',
		require: [
			{ pattern: LOOP, hint: 'Sayıları elle toplama: dizinin üzerinde bir döngü kur.' },
			{ pattern: /yollar\s*\[|(içinde|icinde|in)\s+yollar(?![\p{L}\p{N}_])/u, hint: 'Döngünün içinde `yollar` dizisinin elemanlarını oku.' },
		],
		solution: 'tamsayı[] yollar = [12, 7, 30, 5];\ntamsayı toplam = 0;\n\niçin (y içinde yollar) {\n    toplam = toplam + y;\n}\nprint(toplam);\n',
		doc: { href: '/tr/guide/arrays-json/', label: 'Diziler ve JSON' },
	},
	{
		id: 'nesne',
		inscription: 'Her atın bir adı var',
		title: 'Nesneler',
		body: [
			'Bir şeyin birkaç özelliğini birlikte tutmak için `json` nesnesi kullanırsın. Her değerin bir anahtarı vardır: `json at = {"ad": "Akbuz", "kanat": 2};`',
			'`at["ad"]` değeri okur ("Akbuz"). `at["hız"] = 80;` yeni bir anahtar ekler ya da var olanı değiştirir.',
		],
		task: 'Akbuz’a `renk` anahtarıyla `"ak"` değerini ekle. Sonra adı ve rengi nesneden okuyarak `Akbuz ak renkli` yazdır.',
		starter: 'json at = {"ad": "Akbuz", "kanat": 2};\n\n// renk ekle, sonra yazdır\n',
		expected: 'Akbuz ak renkli',
		require: [
			{ pattern: /at\s*\[\s*"renk"\s*\]\s*=(?!=)|at\.renk\s*=(?!=)/u, hint: '`at["renk"] = "ak";` ile nesneye yeni anahtarı ekle.' },
			{ pattern: /at\s*\[\s*"ad"\s*\]|at\.ad(?![\p{L}\p{N}_])/u, hint: 'Adı elle yazma: `at["ad"]` ile nesneden oku.' },
			{ pattern: /at\s*\[\s*"renk"\s*\](?!\s*=[^=])|at\.renk(?!\s*=[^=])(?![\p{L}\p{N}_])/u, hint: 'Rengi de elle yazma: `at["renk"]` ile nesneden oku.' },
		],
		solution: 'json at = {"ad": "Akbuz", "kanat": 2};\n\nat["renk"] = "ak";\nprint(at["ad"] + " " + at["renk"] + " renkli");\n',
		doc: { href: '/tr/guide/arrays-json/', label: 'Diziler ve JSON' },
	},
	{
		id: 'hata',
		inscription: 'Düşen kalkar yol sürer',
		title: 'Hatalar',
		body: [
			'Bir fonksiyon devam edemeyeceği bir durumla karşılaşırsa `fırlat` ile hata verir. Yakalanmayan hata programı durdurur.',
			'`dene { … } yakala (e) { … }` ile hatayı yakalarsın: `dene` bloğunda bir hata fırlatılırsa kalan satırlar atlanır, `yakala` bloğu çalışır ve `e` fırlatılan değeri tutar. İngilizcesi `try` ve `catch`.',
		],
		task: 'Alttaki program sıfıra bölmeye çalışınca duruyor. İki `print` satırını bir `dene` bloğuna al, hatayı yakala ve `"Hata: " + e` yazdır.',
		starter: 'fonksiyon böl(tamsayı a, tamsayı b) {\n    eğer (b == 0) {\n        fırlat "sıfıra bölünmez";\n    }\n    döndür a / b;\n}\n\nprint(böl(10, 2));\nprint(böl(10, 0));\n',
		expected: '5\nHata: sıfıra bölünmez',
		require: [
			{ pattern: TRY, hint: 'Hata verebilecek satırları `dene { … }` bloğuna al.' },
			{ pattern: CATCH, hint: 'Hatayı `yakala (e) { … }` ile yakala.' },
		],
		solution: 'fonksiyon böl(tamsayı a, tamsayı b) {\n    eğer (b == 0) {\n        fırlat "sıfıra bölünmez";\n    }\n    döndür a / b;\n}\n\ndene {\n    print(böl(10, 2));\n    print(böl(10, 0));\n} yakala (e) {\n    print("Hata: " + e);\n}\n',
		doc: { href: '/tr/guide/error-handling/', label: 'Hata Yönetimi' },
	},
	{
		id: 'tip',
		inscription: 'Kendi tipini kendin kur',
		title: 'Kendi tipin',
		body: [
			'Bir şeyin birkaç özelliğini hep birlikte taşımak için kendi tipini tanımlarsın: `tip At { metin ad; tamsayı hiz; }` Her alanın bir tipi ve bir adı var. `tip` yerine `struct` da yazabilirsin.',
			'Bu tipte bir değeri alan adlarıyla kurarsın: `At akbuz = { ad: "Akbuz", hiz: 80 };` Alanlar nokta ile okunur: `akbuz.ad`. İlk parametresi `At` olan bir fonksiyonu noktayla da çağırabilirsin: `tanit(akbuz)` ile `akbuz.tanit()` aynı çağrıdır.',
		],
		task: '`At` tipini `ad` (metin) ve `hiz` (tamsayı) alanlarıyla tanımla. Sonra bir `At` alıp `Akbuz saatte 80 km koşar` gibi bir cümle döndüren `tanit` fonksiyonunu yaz. Alttaki satırlar ikisini de kullanıyor.',
		starter: '// At tipini ve tanit fonksiyonunu buraya yaz\n\n\nAt akbuz = { ad: "Akbuz", hiz: 80 };\nAt boz = { ad: "Boz", hiz: 95 };\nprint(akbuz.tanit());\nprint(boz.tanit());\n',
		expected: 'Akbuz saatte 80 km koşar\nBoz saatte 95 km koşar',
		require: [
			{ pattern: STRUCT('At'), hint: '`tip At { metin ad; tamsayı hiz; }` diye kendi tipini tanımla.' },
			{ pattern: declares('tanit'), hint: '`fonksiyon tanit(At a): metin { … }` diye bir fonksiyon tanımla.' },
			{ pattern: /akbuz\.tanit\s*\(\s*\)[\s\S]*boz\.tanit\s*\(\s*\)/u, hint: 'Alttaki satırları silme: `akbuz.tanit()` ve `boz.tanit()` sonuçlarını yazdırmalı.' },
		],
		solution: 'tip At {\n    metin ad;\n    tamsayı hiz;\n}\n\nfonksiyon tanit(At a): metin {\n    döndür a.ad + " saatte " + a.hiz + " km koşar";\n}\n\nAt akbuz = { ad: "Akbuz", hiz: 80 };\nAt boz = { ad: "Boz", hiz: 95 };\nprint(akbuz.tanit());\nprint(boz.tanit());\n',
		doc: { href: '/tr/guide/structs/', label: 'Yapılar ve Yöntemler' },
	},
	{
		id: 'suru',
		inscription: 'Sürü yola çıktı',
		title: 'Sürünün en hızlısı',
		body: [
			'Son taşta öğrendiklerin birleşiyor. Bir dizi nesne tutabilir: `json[] sürü = [{"ad": "Akbuz"}, {"ad": "Boz"}];` ve `sürü[1]["ad"]` "Boz" olur.',
			'Bir dizideki en büyük değeri bulmak için ilk elemanı “şimdiye kadarki en iyi” say, sonra kalanları tek tek onunla karşılaştır.',
		],
		task: '`en_hizli` adında bir fonksiyon yaz: atların dizisini alsın, `hiz` değeri en büyük olan atı döndürsün. Bir döngü ve `eğer` kullan.',
		starter: 'json[] suru = [\n    {"ad": "Akbuz", "hiz": 80},\n    {"ad": "Boz", "hiz": 95},\n    {"ad": "Kara", "hiz": 70}\n];\n\n// en_hizli fonksiyonunu buraya yaz\n\n\njson kazanan = en_hizli(suru);\nprint("En hızlı: " + kazanan["ad"]);\n',
		expected: 'En hızlı: Boz',
		require: [
			{ pattern: declares('en_hizli'), hint: '`fonksiyon en_hizli(json[] atlar) { … }` diye bir fonksiyon tanımla.' },
			{ pattern: LOOP, hint: 'Kazananı elle seçme: atların üzerinde bir döngü kur.' },
			{ pattern: IF, hint: 'Döngüde her atın `hiz` değerini `eğer` ile şimdiye kadarki en hızlıyla karşılaştır.' },
		],
		solution: 'json[] suru = [\n    {"ad": "Akbuz", "hiz": 80},\n    {"ad": "Boz", "hiz": 95},\n    {"ad": "Kara", "hiz": 70}\n];\n\nfonksiyon en_hizli(json[] atlar) {\n    json en = atlar[0];\n    için (tamsayı i = 1; i < len(atlar); i++) {\n        eğer (atlar[i]["hiz"] > en["hiz"]) {\n            en = atlar[i];\n        }\n    }\n    döndür en;\n}\n\njson kazanan = en_hizli(suru);\nprint("En hızlı: " + kazanan["ad"]);\n',
		doc: { href: '/tr/guide/functions/', label: 'Fonksiyonlar' },
	},
];

const en: Lesson[] = [
	{
		id: 'soz',
		inscription: 'The word became writing',
		title: 'First words',
		body: [
			'Every journey starts with a word. To put something on the screen, Tulpar has `print`.',
			'The text goes in double quotes and the line ends with `;`: `print("Hi");`',
		],
		task: 'Print exactly `Hello, Tulpar!`.',
		starter: '// Write your code here\n',
		expected: 'Hello, Tulpar!',
		require: [],
		solution: 'print("Hello, Tulpar!");\n',
		doc: { href: '/guide/syntax/', label: 'Syntax' },
	},
	{
		id: 'degisken',
		inscription: 'Four tulpars eight wings',
		title: 'Variables',
		body: [
			'To keep a value, give it a name: `int tulpars = 4;`',
			'`int` is the type (in Turkish, `tamsayı`), `tulpars` the name and `4` the value. Variables work with `+ - * /`, and a result can go into a new variable.',
		],
		task: 'The herd has 4 tulpars with 2 wings each. Work out the number of wings in a variable called `total` and print it.',
		starter: 'int tulpars = 4;\nint wings = 2;\n\n// work out the wings, then print them\n',
		expected: '8',
		require: [
			{
				pattern: /(?<![\p{L}\p{N}_])(tulpars\s*\*\s*wings|wings\s*\*\s*tulpars)(?![\p{L}\p{N}_])/u,
				hint: 'Don’t type the answer: multiply `tulpars` and `wings` with `*`.',
			},
			{
				pattern: /(?<![\p{L}\p{N}_])total\s*=/u,
				hint: 'Keep the result in a variable called `total`, then print that.',
			},
		],
		solution: 'int tulpars = 4;\nint wings = 2;\nint total = tulpars * wings;\nprint(total);\n',
		doc: { href: '/guide/syntax/', label: 'Syntax' },
	},
	{
		id: 'dongu',
		inscription: 'A road is counted stone by stone',
		title: 'Loops',
		body: [
			'Instead of writing the same thing again and again, you loop. `for (int i = 1; i <= 3; i++) { … }` runs its body three times, with `i` at 1, 2 and 3.',
			'`"Stone " + i` joins text and a number. You can write `için` instead of `for`: both compile to the same code.',
		],
		task: 'Count the 5 stones on the road: print `Stone 1`, `Stone 2` … `Stone 5`, one per line. Use a loop.',
		starter: '// count from 1 to 5\n',
		expected: 'Stone 1\nStone 2\nStone 3\nStone 4\nStone 5',
		require: [{ pattern: LOOP, hint: 'Don’t write five lines by hand: use a loop (`for` or `while`).' }],
		solution: 'for (int i = 1; i <= 5; i++) {\n    print("Stone " + i);\n}\n',
		doc: { href: '/guide/control-flow/', label: 'Control flow' },
	},
	{
		id: 'fonksiyon',
		inscription: 'Write it once call it often',
		title: 'Functions',
		body: [
			'To write a job once and use it as often as you like, you give it a name: that is a function. `func double(int x) { return x * 2; }` takes a number and gives back twice it.',
			'Calling `double(5)` sets `x` to 5, and the call is worth 10. In Turkish you can write `fonksiyon` and `döndür` instead of `func` and `return`.',
		],
		task: 'Write a function called `count_wings`: it takes a number of tulpars and returns how many wings they have in all (each tulpar has 2). The two lines below call it.',
		starter: '// write count_wings here\n\n\nprint(count_wings(3));\nprint(count_wings(7));\n',
		expected: '6\n14',
		require: [
			{ pattern: declares('count_wings'), hint: 'Declare a function: `func count_wings(int tulpars) { … }`.' },
			{ pattern: RETURN, hint: 'The function has to give its result back with `return`.' },
			{ pattern: calls('count_wings', 3, 7), hint: 'Keep the two lines at the bottom: `print(count_wings(3));` and `print(count_wings(7));` print the results.' },
		],
		solution: 'func count_wings(int tulpars) {\n    return tulpars * 2;\n}\n\nprint(count_wings(3));\nprint(count_wings(7));\n',
		doc: { href: '/guide/functions/', label: 'Functions' },
	},
	{
		id: 'dizi',
		inscription: 'Stones in a row make a road',
		title: 'Arrays',
		body: [
			'To keep many values in order under one name, you use an array: `int[] numbers = [3, 5, 8];` Counting starts at 0: `numbers[0]` is 3, `numbers[2]` is 8. `len(numbers)` gives how many there are.',
			'To take each element in turn: `for (n in numbers) { … }`. Each time round, `n` is the next element.',
		],
		task: 'The lengths of the road’s four legs are in the `legs` array. Add them all to `total` with a loop and print the total.',
		starter: 'int[] legs = [12, 7, 30, 5];\nint total = 0;\n\n// add every leg to the total, then print it\n',
		expected: '54',
		require: [
			{ pattern: LOOP, hint: 'Don’t add the numbers by hand: loop over the array.' },
			{ pattern: /legs\s*\[|(in|içinde|icinde)\s+legs(?![\p{L}\p{N}_])/u, hint: 'Read the elements of the `legs` array inside the loop.' },
		],
		solution: 'int[] legs = [12, 7, 30, 5];\nint total = 0;\n\nfor (leg in legs) {\n    total = total + leg;\n}\nprint(total);\n',
		doc: { href: '/guide/arrays-json/', label: 'Arrays and JSON' },
	},
	{
		id: 'nesne',
		inscription: 'Every horse has a name',
		title: 'Objects',
		body: [
			'To keep several facts about one thing together, you use a `json` object. Every value has a key: `json horse = {"name": "Akbuz", "wings": 2};`',
			'`horse["name"]` reads a value ("Akbuz"). `horse["speed"] = 80;` adds a new key, or changes one that is there.',
		],
		task: 'Give Akbuz a `colour` key with the value `"white"`. Then print `Akbuz is white`, reading the name and the colour from the object.',
		starter: 'json horse = {"name": "Akbuz", "wings": 2};\n\n// add the colour, then print\n',
		expected: 'Akbuz is white',
		require: [
			{ pattern: /horse\s*\[\s*"colour"\s*\]\s*=(?!=)|horse\.colour\s*=(?!=)/u, hint: 'Add the new key with `horse["colour"] = "white";`.' },
			{ pattern: /horse\s*\[\s*"name"\s*\]|horse\.name(?![\p{L}\p{N}_])/u, hint: 'Don’t type the name: read it from the object with `horse["name"]`.' },
			{ pattern: /horse\s*\[\s*"colour"\s*\](?!\s*=[^=])|horse\.colour(?!\s*=[^=])(?![\p{L}\p{N}_])/u, hint: 'Don’t type the colour either: read it with `horse["colour"]`.' },
		],
		solution: 'json horse = {"name": "Akbuz", "wings": 2};\n\nhorse["colour"] = "white";\nprint(horse["name"] + " is " + horse["colour"]);\n',
		doc: { href: '/guide/arrays-json/', label: 'Arrays and JSON' },
	},
	{
		id: 'hata',
		inscription: 'A fallen rider rises and rides on',
		title: 'Errors',
		body: [
			'When a function meets something it cannot go on with, it raises an error with `throw`. An error nobody catches stops the program.',
			'`try { … } catch (e) { … }` catches it: if something in the `try` block throws, the rest of the block is skipped, the `catch` block runs and `e` holds what was thrown. In Turkish: `dene` and `yakala`.',
		],
		task: 'The program below stops when it divides by zero. Put the two `print` lines in a `try` block, catch the error and print `"Error: " + e`.',
		starter: 'func divide(int a, int b) {\n    if (b == 0) {\n        throw "cannot divide by zero";\n    }\n    return a / b;\n}\n\nprint(divide(10, 2));\nprint(divide(10, 0));\n',
		expected: '5\nError: cannot divide by zero',
		require: [
			{ pattern: TRY, hint: 'Put the lines that can fail in a `try { … }` block.' },
			{ pattern: CATCH, hint: 'Catch the error with `catch (e) { … }`.' },
		],
		solution: 'func divide(int a, int b) {\n    if (b == 0) {\n        throw "cannot divide by zero";\n    }\n    return a / b;\n}\n\ntry {\n    print(divide(10, 2));\n    print(divide(10, 0));\n} catch (e) {\n    print("Error: " + e);\n}\n',
		doc: { href: '/guide/error-handling/', label: 'Error handling' },
	},
	{
		id: 'tip',
		inscription: 'Make a type of your own',
		title: 'Your own type',
		body: [
			'To carry several facts about one thing together, you define a type of your own: `struct Horse { str name; int speed; }` Every field has a type and a name. In Turkish it is `tip`.',
			'You build a value of that type with the field names: `Horse akbuz = { name: "Akbuz", speed: 80 };` Fields are read with a dot: `akbuz.name`. A function whose first parameter is a `Horse` can be called with a dot too: `describe(akbuz)` and `akbuz.describe()` are the same call.',
		],
		task: 'Define the `Horse` type with the fields `name` (str) and `speed` (int). Then write a function `describe` that takes a `Horse` and returns a sentence like `Akbuz runs 80 km an hour`. The lines below use both.',
		starter: '// write the Horse type and describe here\n\n\nHorse akbuz = { name: "Akbuz", speed: 80 };\nHorse boz = { name: "Boz", speed: 95 };\nprint(akbuz.describe());\nprint(boz.describe());\n',
		expected: 'Akbuz runs 80 km an hour\nBoz runs 95 km an hour',
		require: [
			{ pattern: STRUCT('Horse'), hint: 'Define your type: `struct Horse { str name; int speed; }`.' },
			{ pattern: declares('describe'), hint: 'Declare a function: `func describe(Horse h): str { … }`.' },
			{ pattern: /akbuz\.describe\s*\(\s*\)[\s\S]*boz\.describe\s*\(\s*\)/u, hint: 'Keep the lines at the bottom: they print `akbuz.describe()` and `boz.describe()`.' },
		],
		solution: 'struct Horse {\n    str name;\n    int speed;\n}\n\nfunc describe(Horse h): str {\n    return h.name + " runs " + h.speed + " km an hour";\n}\n\nHorse akbuz = { name: "Akbuz", speed: 80 };\nHorse boz = { name: "Boz", speed: 95 };\nprint(akbuz.describe());\nprint(boz.describe());\n',
		doc: { href: '/guide/structs/', label: 'Structs & Methods' },
	},
	{
		id: 'suru',
		inscription: 'The herd sets out',
		title: 'The fastest of the herd',
		body: [
			'On the last stone, what you have learned comes together. An array can hold objects: `json[] herd = [{"name": "Akbuz"}, {"name": "Boz"}];` and `herd[1]["name"]` is "Boz".',
			'To find the biggest value in an array, take the first element as the best so far, then compare each of the others with it.',
		],
		task: 'Write a function called `fastest`: it takes the array of horses and returns the one with the highest `speed`. Use a loop and an `if`.',
		starter: 'json[] herd = [\n    {"name": "Akbuz", "speed": 80},\n    {"name": "Boz", "speed": 95},\n    {"name": "Kara", "speed": 70}\n];\n\n// write fastest here\n\n\njson winner = fastest(herd);\nprint("Fastest: " + winner["name"]);\n',
		expected: 'Fastest: Boz',
		require: [
			{ pattern: declares('fastest'), hint: 'Declare a function: `func fastest(json[] horses) { … }`.' },
			{ pattern: LOOP, hint: 'Don’t pick the winner by hand: loop over the horses.' },
			{ pattern: IF, hint: 'In the loop, compare each horse’s `speed` with the fastest so far using `if`.' },
		],
		solution: 'json[] herd = [\n    {"name": "Akbuz", "speed": 80},\n    {"name": "Boz", "speed": 95},\n    {"name": "Kara", "speed": 70}\n];\n\nfunc fastest(json[] horses) {\n    json best = horses[0];\n    for (int i = 1; i < len(horses); i++) {\n        if (horses[i]["speed"] > best["speed"]) {\n            best = horses[i];\n        }\n    }\n    return best;\n}\n\njson winner = fastest(herd);\nprint("Fastest: " + winner["name"]);\n',
		doc: { href: '/guide/functions/', label: 'Functions' },
	},
];

export const LESSONS: Record<Locale, Lesson[]> = { tr, en };

const normalise = (s: string) =>
	s
		.replace(/\r\n/g, '\n')
		.split('\n')
		.map((line) => line.replace(/\s+$/, ''))
		.join('\n')
		.replace(/\n+$/, '');

export type Verdict =
	| { ok: true }
	| { ok: false; kind: 'error'; message: string }
	| { ok: false; kind: 'output' }
	| { ok: false; kind: 'require'; hint: string };

/** Judge a run of `lesson`: the output first, then how it was written. */
export function judge(lesson: Lesson, source: string, output: string, error: string | null): Verdict {
	if (error) return { ok: false, kind: 'error', message: error };
	if (normalise(output) !== lesson.expected) return { ok: false, kind: 'output' };
	const code = source.replace(/\/\/[^\n]*/g, ''); // comments don't count
	for (const r of lesson.require) if (!r.pattern.test(code)) return { ok: false, kind: 'require', hint: r.hint };
	return { ok: true };
}
