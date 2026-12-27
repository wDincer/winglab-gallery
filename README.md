# WINGLAB — Proje Galerisi

31 Ekim ve 1 Kasım 2026'da üretilen 14 öğrenci oyununu tek sitede bir araya getirir. Ana sayfada oyunlar listelenir; her oyunun detay sayfasındaki **Projeye git** bağlantısı, oyunu yeni sekmede açar.

Oyunlar pakete dahildir. Eski proje klasörlerinin açık olması, eski portlar veya ayrı oyun sunucuları gerekmez. Üçüncü taraf kütüphaneler, kamera modelleri, sesler ve lisans dosyaları oyunlarla birlikte korunmuştur. İlk Docker imajı indirildikten sonra çalışma sırasında internet gerekmez.

## Nebula Wing çevrimiçi düello

`/oyunlar/nebula-wing/` sayfasında klavyeyi veya kamerayı seç. **Tek oyunculu** görevde beş düşman gemisi var. **Çok oyunculu** düelloda ilk pilot ikinci oyuncuyu bekler. Aynı sunucuya bağlanan iki pilot üç saniye sonra karşı karşıya başlar. Başka gemi yoktur. İki gemi aynı anda imha edilirse sonuç beraberliktir. Bir pilot ayrılırsa maç sona erer. Yeni rakip aramak için sonuç ekranındaki düğmeyi kullan.

Yerel deneme için `npm run dev` komutunu çalıştırıp iki tarayıcı penceresinde `http://127.0.0.1:8080/oyunlar/nebula-wing/` adresini aç. Farklı cihazlarda iki pilot da aynı sunucunun adresini kullanmalı. Kamera görüntüsü cihazda işlenir. Sunucu yalnızca uçuş ve ateş komutlarını alır.

Sunucu uçuşu, ışınları ve hasarı saniyede 60 adımda hesaplar. İstemciye saniyede 20 durum güncellemesi gönderir. Eşleşmeler bellekte tutulduğu için tek Node.js süreci veya tek Docker kopyası kullan. Oyunla aynı alan adındaki `/api/nebula/stream` için SSE akışına, `/api/nebula/input` ve `/api/nebula/leave` için POST isteklerine izin ver. Ters vekil sunucuda akış tamponlamasını kapat ve özgün Host ile X-Forwarded-Proto başlıklarını koru. Yalnızca statik dosyaları sunmak düello için yeterli olmaz.

## Miyavlayan Keçiler çevrimiçi düello

`/oyunlar/nyan-duello/` sayfasında **Tek oyunculu** seçeneğiyle bilgisayara karşı oyna veya **Çok oyunculu** seçeneğiyle çevrimiçi düelloya katıl. İlk oyuncu kedisini seçer, ikinci oyuncu kalan kediyle uçar.

Her iki modda da ekranda her kedi için **5 kalp** görünür. Her isabet yarım kalp götürür. Rakibini 10 kez vurunca kazanırsın. Kedilerden biri bir tam kalp kaybettiğinde “Lülülü” sesi çalar. Çevrimiçi düelloda iki oyuncu da bu sesi duyar. Sonuç müziği son “Lülülü” kaydı bittikten sonra başlar.

**W** ile yüksel, **S** ile alçal. Tuşu bırakınca o yükseklikte süzülürsün. **B** ile kanat çırpabilir, ok tuşlarıyla uçuşu yönetebilir veya kamerayla oynayabilirsin.

Nebula Wing ile aynı sunucuyu kullanan bu oyun kendi eşleştirme sırasına sahiptir. `/api/nyan/` altındaki SSE ve POST isteklerini de aynı Node.js sürecine yönlendir. [Oyun ve sunucu ayrıntıları](docs/nyan-duello.md)

## GÖKBEY TEKNOFEST

`/oyunlar/gokbey-teknofest/` adresinde klavye veya kamera kontrolünü seç. Her iki modda da 5,34 km boyunca 15 çift katlı geçit var.

**Çok oyunculu** modda ilk gelen oyuncu pilot olur ve imha ediciyi bekler. İlk oyuncu kuleden, ikinci oyuncu karşı uçtan kalkar. Pilot 15 geçidi tamamlayınca kazanır. İmha edici pilota 5 kez isabet ettirerek veya ona çarparak kazanır. Ateş için Boşluk tuşunu ya da ekrandaki Ateş düğmesini basılı tut. Kaçan atışlar sayılmaz. Geçidi kaçıran pilot son kontrol noktasına döner ve aldığı isabetler korunur.

**Tek oyunculu** modda kartallardan kaç, coin topla ve geçitlerin alt veya üst katından geç. Boşluk ile duraklatabilir, R ile yeni bir uçuş başlatabilirsin. İki modda da W ve S irtifayı, A ve D yönü değiştirir. G ile gaz ver, C ile kamerayı değiştir.

Çevrimiçi eşleştirme için `/api/gokbey/stream` akışını ve `/api/gokbey/input`, `/api/gokbey/leave` isteklerini aynı Node.js sürecine yönlendir. Kamera görüntüsü cihazda işlenir. Uçuşu, geçitleri, isabetleri ve sonucu sunucu hesaplar.

## Duckrooms

`/oyunlar/duckrooms/` sayfasında **Tek oyunculu** modda ördekle uç, ÇIKIŞ oklarını izle ve canavarlardan kaç. Her 10 odadan birinde 15 saniyelik rastgele güç veren bir kutu bulabilirsin.

**Çok oyunculu** modda ilk oyuncu ördek olur ve ikinci oyuncuyu bekler. Ördek yeşil çıkışa ulaşırsa kazanır. İkinci oyuncu canavarı yönetir ve arada duvar yokken ördeğe 1 metre kadar yaklaşırsa kazanır. Dalgalar ilerledikçe yardımcı canavarlar hızlanır ve sayıları artar. Yardımcılar ördeği yalnızca 2 saniye sersemletir.

İki oyuncu da havada süzülen turkuaz kutulardan tek kullanımlık dondurma gücü alabilir. Rakibine dön. Aranızda duvar yoksa ve mesafe en fazla 24 metreyse **F** tuşuyla veya **Sabitle** düğmesiyle rakibini 5 saniye hareketsiz bırakabilirsin.

Ördek için **B** veya **Boşluk** ile kanat çırp. Canavar için **W / S** ile ileri veya geri git, **Q / E** ile yana kay. Her iki rolde de **A / D** ile dön.

`/api/duck/stream` SSE akışını ve `/api/duck/input`, `/api/duck/leave` POST isteklerini aynı Node.js sürecine yönlendir. Kamera görüntüsü cihazda kalır. Oyuncular sunucuya yalnızca kontrol komutlarını gönderir.

## Docker Compose ile çalıştırma

Docker Desktop veya Docker Engine ve Compose kurulu olmalıdır. Bu klasörde:

```sh
docker compose up -d --build
```

Sunucu panellerinde çalışma dizini depo kökü, Compose dosyası yolu `./docker-compose.yml` olmalıdır. Dosyayı açıkça seçmek için `docker compose -f ./docker-compose.yml up -d --build` kullanabilirsin.

Site: **http://localhost:8080/**

```sh
docker compose ps
docker compose logs --tail=50
docker compose down
```

Varsayılan portu değiştirmek için `.env.example` dosyasını `.env` adıyla kopyalayıp `PORT=8080` değerini düzenle. `BIND_ADDRESS=0.0.0.0`, aynı ağdaki cihazlardan erişime izin verir. Yalnız bu bilgisayardan erişim için `BIND_ADDRESS=127.0.0.1` kullanabilirsin.

Uzak bir sunucuda da aynı klasörü taşıyıp aynı Compose komutunu çalıştırabilirsin. Kamera ile oyun için alan adında HTTPS kullan; `localhost` kamera erişimini doğrudan destekler. Ağ üzerinden HTTP ile erişimde oyunların klavye modu kullanılabilir.

## Dokploy üzerinde HTTPS

`docker-compose.dokploy.yml`, mevcut Dokploy Traefik servisini kullanır. Alan adı yönlendirmesi, HTTP → HTTPS geçişi ve Let's Encrypt sertifika isteği bu dosyada tanımlıdır. Uygulamanın iç portu `8080` olarak kalır.

1. Dokploy uygulamasında Compose dosyası yolunu `./docker-compose.dokploy.yml` yap.
2. Environment bölümüne `.env.dokploy.example` içeriğini ekle. `APP_DOMAIN` yalnızca host adı olmalı; `https://`, port veya yol ekleme.
3. Aynı alan adına ait Domains sekmesindeki otomatik kaydı kaldır; bu alan adının yönlendirmesini Compose dosyası yönetecek.
4. Kaydet ve **Deploy** çalıştır. Başarılı dağıtımdan sonra `https://<APP_DOMAIN>/` adresini aç.

Bu dosya, standart Dokploy kurulumundaki `dokploy-network` ağını, `web` / `websecure` girişlerini ve `letsencrypt` sertifika çözücüsünü bekler. Ağ veya çözücü adı özelleştirildiyse ilgili `TRAEFIK_NETWORK` / `TRAEFIK_CERT_RESOLVER` değişkenini güncelle. Gelen TCP `80` ve `443` trafiği Traefik'e ulaşmalıdır; HTTP-01 doğrulamasını ve sertifika yenilemeyi Traefik yapar. Compose dosyası bu mevcut sunucu bileşenlerini kurmaz veya değiştirmez.

Yapılandırmayı dağıtımdan önce denetlemek için:

```sh
docker compose --env-file .env.dokploy.example -f docker-compose.dokploy.yml config --quiet
```

Sertifika alınamazsa sunucuda `docker logs dokploy-traefik --since 10m --tail 100` çıktısını kontrol et. `nonexistent certificate resolver` mevcut Traefik çözücüsünün adını/yapılandırmasını, `rateLimited` sertifika sağlayıcısının belirttiği bekleme süresini kontrol etmeyi gerektirir. `sslip.io` ortak bir DNS hizmetidir; bu adrese de host adına özel TLS sertifikası alınabilir, ancak ortak sertifika kotaları uygulanabilir.

Kaynaklar: [Dokploy manuel Compose yönlendirmesi](https://docs.dokploy.com/docs/core/docker-compose/domains), [Traefik ACME / HTTP-01](https://doc.traefik.io/traefik/v3.3/https/acme/), [sslip.io TLS açıklaması](https://nip.io/).

## İçerik

- 14 oyun, 14 detay sayfası ve gerçek oyun görselleri.
- Katalogla aynı açık arka planda dönen proje kartları; seçili oyun için yeni sekmede “Projeye git” bağlantısı.
- Kart seçimi, sürükleme, ok tuşları ve otomatik dönüşü duraklatma.
- Proje/takım arama, uçak/kuş filtresi ve gün filtresi.
- Arama ve filtreler URL'de tutulur; filtrelenmiş görünüm paylaşılabilir.
- Görev, araç, dünya, vücut kontrolü ve klavye bilgileri.
- Telefon ve masaüstü için uyarlanmış arayüz.
- Oyunların tamamı `/oyunlar/<proje>/` altında sunulur.

24 Ekim'deki Nitrojen ve ana Hidrojen uygulaması bu 14 oyunluk koleksiyona dahil değildir.

## Geliştirme

Node.js 22 veya sonrası yeterlidir; ek npm paketi kurulmaz.

```sh
npm run dev
```

`src/projects.mjs`: proje metinleri ve sıralama.

`src/styles.css`, `src/app.js`: katalog tasarımı, arama ve filtreler.

`src/showcase.css`, `src/showcase.js`: dönen kartlar ve seçili proje bağlantıları.

`scripts/build.mjs`: ana sayfa ve detay sayfalarını üretir.

```sh
npm run build
npm run check
npm test
```

`public/oyunlar/` içindeki oyun kopyaları bağımsızdır; asıl öğrenci projeleri değiştirilmedi. Orijinal klasörlerden yeniden toplamak için bu bilgisayarda `npm run collect`, ardından `npm run build` çalıştır. Kaynak eşlemesi `scripts/collect-games.mjs` dosyasındadır; başka bilgisayarda bu adım gerekmez. Derlenmiş `public/` klasörü Docker imajına doğrudan kopyalanır.

Amazon Tukan'ın galeri kopyasında iki çırpışta kalkış, çırpış başına 50 metre yükseliş ve 480 çikolatanın üç boyutlu dağılımı bulunur. Çikolata toplama yarıçapı 30 metredir; yakın geçişler de toplama sayılır. Kalkışın iki çırpışı 100 metre yükseliş sağlar; sonraki çırpışlar 50 metre ekler ve kısa aralıklarla yapılan çırpışlar birikir. Yükseliş 1200 metre tavanında durur. `collect`, galeri kopyalarını özgün klasörlerden yeniden oluşturduğu için bu değişiklikleri üzerine yazar; normal geliştirme ve dağıtımda yalnızca `build` kullanılır. Oyun dosyalarını değiştirirken `data/game-manifest.json` içindeki ilgili dosyaların boyut ve SHA-256 kayıtları da güncellenmelidir.

Duckrooms'un galeri kopyasında ördek %10 büyütülmüştür. Model, kanat ve gövde çarpışma ölçüleri aynı ölçeği kullanır. Bilgisayarın yönettiği canavarların yaklaşma, takip ve geri çekilme hızları %25 azaltılmıştır. Ördek duvara veya sütuna çarpınca 180° döner ve uçmaya devam eder.

## Doğrulama

Testler koleksiyonun 7+7 dağılımını, 14 detay ve oyun bağlantısını, her oyun dosyasının HTTP erişimini ve MIME türünü, alt dizinlerden modül/varlık yüklemeyi, dosya bütünlüğünü, ses için Range desteğini ve hata sayfalarını denetler. Amazon Tukan testleri, 15/30/60 FPS'de kalkışı, kamera/klavye çırpışı başına 50 metre yükselişi, yükseliş birikimini ve tavanını, tek kol/jitter filtrelerini, takip kaybını, süzülüşü, arazi çarpışmasını ve çikolataların üç boyutlu dağılım/toplanmasını doğrular.

Duckrooms testleri model/çarpışma ölçeğini, 30/60 FPS'de duvar-sütun-köşe temasında güvenli geri dönüşü, tekrarlanan temasları, yüksek hızda ince duvardan geçmemeyi, duraklama/takip kaybını ve canavarın tüm hareket aşamalarındaki hızını doğrular.

Kamera görüntüsü cihazda işlenir. Galeri hesap, kayıt veya görüntü aktarımı eklemez.
