# Miyavlayan Keçiler · Kozmik Düello

Nyan Cat reçel, Shadow Cat Çokokrem fırlatır. Tek oyunculu ve çevrimiçi düellolarda her kedinin göstergesinde **5 dolu kalp** vardır. Her isabet yarım kalp götürür. İlk isabette bir kalbin yarısı, ikinci isabette kalan yarısı boşalır. Rakibini **10 kez** vurduğunda son kalbini de tüketir ve düelloyu kazanırsın.

## Uçuş ve ateş

- **W** tuşuna basılı tutarak yüksel, **S** ile alçal. Tuşu bıraktığında dikey hareket durur ve kedin o yükseklikte süzülür.
- **B** ile kanat çırp. **←** ve **→** ile dön, **↑** ile yavaşla, **↓** ile dalışa geç.
- **Boşluk** ile ateş et. Nişangâh yeşile döndüğünde rakibe kilitlenmişsindir.
- Kamerayla oynarken yükselmek için kollarını kaldırıp aşağı çırp. Bir kolunu indirerek o yöne dön. İki kolunu omuz hizasında açarak süzül. Her atış için ellerini açıp yeniden birleştir.

## Çevrimiçi düello

Giriş ekranında klavye veya kamera kontrolünü seçip **Çok oyunculu** düğmesine bas. Odaya ilk giren oyuncu Nyan Cat veya Shadow Cat’i seçer. İkinci oyuncu, seçim henüz tamamlanmadıysa bekler ve kalan kediyle katılır. Seçim sabitlenince iki oyuncu da kedisini üç saniyelik geri sayımda görür.

İki kedi de düelloya havada başlar. İkisi de son yarım kalbini aynı anda kaybederse karşılaşma berabere biter.

Karşılaşma çevrimiçiyken duraklatılamaz. Bir oyuncu ayrılırsa diğeri yeni bir rakip arayabilir veya menüye dönebilir. **Yeni rakip ara** her seferinde yeni bir eşleşme başlatır. İlk oyuncu olma sırası yeniden belirlenir.

### Sunucu

İki oyuncu da aynı sunucuda `/oyunlar/nyan-duello/` adresini açmalı. Tarayıcıdan sunucuya yalnızca uçuş ve ateş komutları ile kedi seçimi gider. Sunucu kedi atamalarını, uçuşu, atışları, isabetleri ve sonucu yönetir. Kuyruk ve maçlar bellekte saklanır. `/api/nyan/stream` SSE akışını ve `/api/nyan/select`, `/api/nyan/input`, `/api/nyan/leave` POST isteklerini tek bir sunucu sürecine yönlendir.

`/api/nyan/input` isteğindeki `vertical` alanı, klavyeden gelen dikey hareket komutunu taşır. **W** için `1`, **S** için `-1`, tuşlar bırakıldığında `0` gönderilir. Sunucu kanat çırpma ve yön komutlarını ayrıca işler.

## Tek oyunculu mod

Nyan Cat ile bilgisayarın yönettiği Shadow Cat’e karşı uçarsın. **P** ile oyunu duraklatabilir, **R** ile yeniden başlatabilirsin.

## Sesler

Nyan Cat veya Shadow Cat bir tam kalp kaybettiğinde [“Lülülü, duktur yok mu?”](https://www.myinstants.com/en/instant/duktur-yokmu-duktur-adam-oluyo-lululu-66049/) kaydı çalar. Oyun isabetleri her kedi için ayrı sayar. Bir kedinin aldığı 2., 4., 6., 8. ve 10. isabette sesi duyarsın.

Tek oyunculu modda kalbi sen de kaybetsen rakibin de kaybetse aynı sesi duyarsın. Çevrimiçi düelloda iki oyuncu da `assets/audio/shadow-duktur.mp3` kaydını kendi cihazında duyar. Kayıt hâlâ çalıyorsa başa döner. Sonuç ekranında önce “Lülülü” kaydı tamamlanır, ardından sonuç müziği başlar.

Kedin hasar alınca üç saniyelik bir miyav duyarsın. Oyun bu süreyi doldurmak için `assets/audio/hurt.mp3` kaydını tekrarlar. Son kalbini kaybettiğinde de miyav tamamlanır. Rakibe isabet ettirdiğinde farklı bir ses duyarsın.

Sonuç ekranında kazanan kedinin ürününü görürsün. Nyan Cat kazanırsa Tamek, Shadow Cat kazanırsa Çokokrem müziği çalar. Kaybeden oyuncu bu müziğin ardından Fah kaydını duyar. Kayıt bittiğinde tam ekran video oynatıcısı açılır.

Kullanıcının sesleri pakette şu adlarla saklanır:

- `assets/audio/victory-tamek.mp3`: Salça denince Tamek; Tamekse Koy Sepete!
- `assets/audio/defeat-cokokrem.mp3`: En tatlı Ramazanlar Çokokrem’le başlar!
- `assets/audio/defeat-fah.mp3`: playzz-fah-491090

Tam ekran video, `loss-video.js` tarafından yönetilir; otomatik oynatma engellenirse Oynat düğmesi sunulur. Yeni düello, video bitişi ve Sonuca dön düğmesi oynatıcıyı kapatır. Gizli sekme videoyu bekletir.

Video kaynağı henüz verilmedi. Kullanıcının `Patlama efekti💣 #shorts #edit.m4a` dosyası incelendi: tek `soun` izi, `mp4a` kodeği ve yaklaşık 1,765 saniye ses içeriyor; `vide` izi yok. `loss-video-config.js` içindeki `LOSS_VIDEO_SOURCE`, gerçek MP4/WebM dosyası veya doğrudan video adresi sağlanıncaya kadar `null` kalır. Ses dosyası video gibi gösterilmez. Sunucu MP4/WebM MIME türlerini ve Range isteklerini destekler.

Ses düğmesi tüm sesleri kontrol eder. Duraklatma, takip kaybı ve gizli sekme oyun seslerini bekletir; gizli sekme sonuç müziklerini de bekletir. Yeni düello önceki sonuç müziğini, patlama sırasını ve gecikmiş ses isteklerini temizler. Kamera görüntüsü cihazda kalır.

`npm run check` ve `npm test` ile doğrulanır. Galeriye özgü düzenlemeleri korumak için dağıtımda `npm run build` kullanılır; `collect` çalıştırılmaz.
