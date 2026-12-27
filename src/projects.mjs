export const projects = [
  {
    slug: 'amazon-tukan', title: 'Amazon Tukan', team: 'WINGLAB', date: '2026-10-31', time: '09:34', mode: 'eagle', genre: 'Keşif', image: 'amazon-tukan.png', accent: '#33795e',
    summary: 'Amazon’un üzerinde süzül. Kartalları atlat, doğru çikolatayı topla.',
    description: '500 metrelik bir dağ zirvesinden başlayan bu yolculukta kontrol, kanatların yerine geçen kollarında. Her kanat çırpışında 50 metre yüksel. Amazon ormanının farklı yön ve irtifalarına dağılmış 480 çikolatayı toplarken hareketli kartallardan uzak dur.',
    vehicle: 'Tukan', setting: 'Amazon ormanı', objective: 'Kartallara çarpmadan uç ve çikolata puanını artır.',
    features: ['500 metrelik zirveden iki çırpışta kalkış', 'Her kanat çırpışında 50 metre yükseliş', 'Farklı yön ve irtifalara dağılmış 480 çikolata', 'Hareketli kartal engelleri'],
    keys: [['B', 'Kanat çırp'], ['← →', 'Yön değiştir'], ['↑ ↓', 'Kanat açısını ayarla'], ['R', 'Yeniden başlat']],
    gesture: 'Kollarını omuz hizasına açıp iki kez birlikte aşağı çırparak kalkış yap. Bu iki çırpış toplam 100 metre yükseltir; havada her yeni çırpış 50 metre daha ekler. Bir kolunu indirerek o yöne dön.'
  },
  {
    slug: 'kaan-durum', title: 'KAAN Dürüm Filosu', team: 'Şampiyonlar', date: '2026-10-31', time: '11:03', mode: 'airplane', genre: 'Hava savaşı', image: 'kaan-durum.jpg', accent: '#967b34',
    summary: 'KAAN ile hedefe kilitlen. Alkışın, bir dürüm füzesine dönüşsün.',
    description: 'Bir savaş uçağı, alışılmadık bir mühimmat ve havada hareket eden hedefler. KAAN ile uçarken ekranın merkezindeki düşmana kilitlen; ellerini çırparak çiğköfte dürümünü fırlat ve imha sayacını yükselt.',
    vehicle: 'KAAN', setting: 'Açık hava sahası', objective: 'Yeşil hedef kilidini yakala ve düşman uçaklarını imha et.',
    features: ['Alkışla dürüm füzesi atışı', 'Merkezde yeşil hedef kilidi', 'İmha edilen uçak sayacı'],
    keys: [['↑ ↓', 'Yüksel / alçal'], ['← →', 'Yön değiştir'], ['G', 'Gaz ver'], ['E', 'Kilitli hedefe ateş et']],
    gesture: 'Kollarınla uçuşu kontrol et, gövdeni öne eğerek gaz ver. Yeşil kilitte ellerini çırparak ateş et.'
  },
  {
    slug: 'sarma-ucusu', title: 'Sarma Uçuşu', team: 'Yaprak Sarma', date: '2026-10-31', time: '11:54', mode: 'airplane', genre: 'Parkur', image: 'sarma-ucusu.png', accent: '#377f97',
    summary: 'Bikini Bottom’da uçan bir Batmobil, sekiz halka ve bir tabak sarma.',
    description: 'Bikini Bottom’ın renkli evleri arasında Batmobil ile uç. Robin’in yaprak sarma uzattığı sekiz tam halkanın içinden geçerken sana doğru fırlatılan kitapları manevra yaparak atlat.',
    vehicle: 'Batmobil', setting: 'Bikini Bottom', objective: '2,8 kilometrelik rotada halkalardan geç ve kitaplardan kaç.',
    features: ['Sekiz tam halka', 'Sarma tabağı uzatan Robin', 'Kaçınılacak kitaplar ve çarpışma animasyonu'],
    keys: [['↑ ↓', 'Yüksel / alçal'], ['← →', 'Yön değiştir'], ['G', 'Gaz ver'], ['Boşluk', 'Duraklat / devam et']],
    gesture: 'Kollarını yana açarak uçuşa başla. İki kolunu kaldırarak yüksel, gövdeni öne eğerek hızlan.'
  },
  {
    slug: 'ucan-inek', title: 'Uçan İnek', team: 'İnsancıl Varlıklar', date: '2026-10-31', time: '13:53', mode: 'eagle', genre: 'Toplama', image: 'ucan-inek.jpg', accent: '#7f7750',
    summary: 'Kuleden havalan. Gökyüzündeki samanları topla, uçan pilavcıdan kaç.',
    description: '80 metrelik kuleden havalanıp mahallenin üzerinde istediğin yöne uç. İki elini göğüs hizasının üstünde tutarak 500 metreye kadar yüksel. Farklı yüksekliklere dağılmış 360 saman balyasını toplarken möö sesini duy; havada yaklaşan pilavcının fırlattığı tabaklardan kaç.',
    vehicle: 'Pervane kuyruklu inek', setting: 'Kule ve açık gökyüzü', objective: 'Serbest uçuşta samanları topla, uçan pilavcının tabaklarından kaç.',
    features: ['80 metrelik kuleden serbest kalkış', 'Göğüs hizasının üzerindeki ellerle 500 metreye yükselme', '360 saman balyası ve toplarken möö sesi', 'Uçarak yaklaşan ve tabak fırlatan pilavcı', 'Daha ayrıntılı inek, kule, mahalle ve ışıklandırma'],
    keys: [['B', 'Kanat çırp / hızlan'], ['← →', 'Yön değiştir'], ['↑ ↓', 'Yüksel / alçal'], ['R', 'Yeniden başlat']],
    gesture: 'İki elini göğüs hizasının üstüne kaldırıp tutarak kalk ve yüksel. Göğüs hizasında süzül; ellerini aşağı indirerek alçal. Bir kolunu alçaltarak o yöne dön.'
  },
  {
    slug: 'kizilelma-col', title: 'Kızılelma Çöl Görevi', team: 'Ekmekspor', date: '2026-10-31', time: '14:47', mode: 'airplane', genre: 'Toplama', image: 'kizilelma-col.jpg', accent: '#ac793e',
    summary: 'Çölde develer, balık atan ayılar ve havada toplanacak elmalar.',
    description: 'Kızılelma ile develerin yürüdüğü çölün üzerinde uç. Kutup ayılarının fırlattığı balıklardan kaçarken her biri 500 puan değerindeki elmaları topla. 5.000 puana ulaşınca görev tamamlanır.',
    vehicle: 'Kızılelma', setting: 'Çöl', objective: 'Elma toplayarak 5.000 puana ulaş; balık isabetleri puanını düşürür.',
    features: ['Yürüyen develer ve balık atan ayılar', 'Elma başına 500 puan', 'Kazanma ve kaybetme animasyonları'],
    keys: [['↑ ↓', 'Yüksel / alçal'], ['← →', 'Yön değiştir'], ['G', 'Gaz ver'], ['Boşluk', 'Duraklat / devam et']],
    gesture: 'Kollarını kanat gibi aç, tek kolunu indirerek dön. Gövdeni öne eğerek gazı artır.'
  },
  {
    slug: 'ocean-flight', title: 'Okyanus Macerası', team: 'Azerem', date: '2026-10-31', time: '15:30', mode: 'airplane', genre: 'Keşif', image: 'ocean-flight.jpg', accent: '#2e829c',
    summary: 'Adadan havalan. Altınları topla, uçağını gökyüzünde geliştir.',
    description: 'Bir adadan kalkıp okyanusun üzerinde uçuşa çık. Hasar veren bulutlardan ve yönünü değiştiren kuşlardan kaçın. Dört altınla A350’ye, sekiz altınla F-16’ya dönüşerek yolculuğunu sürdür.',
    vehicle: 'Gelişen uçak', setting: 'Ada ve okyanus', objective: 'Altınları toplayıp uçağını geliştir, 100 canını koru.',
    features: ['Adadan kalkış ve okyanus uçuşu', 'Dört altında A350, sekiz altında F-16', 'Bulut hasarı ve kuş çarpışmaları'],
    keys: [['↑ ↓', 'Yüksel / alçal'], ['← →', 'Yön değiştir'], ['G', 'Gaz ver'], ['C', 'Kamera görünümünü değiştir']],
    gesture: 'Kollarınla irtifanı ve yönünü kontrol et. Gövdeni öne eğerek hızlan, dik durarak normal gaza dön.'
  },
  {
    slug: 'aurora-operasyonu', title: 'Aurora Operasyonu', team: 'WINGLAB', date: '2026-10-31', time: '16:26', mode: 'airplane', genre: 'Hava savaşı', image: 'aurora-operasyonu.jpg', accent: '#6b6ea7',
    summary: 'Kuzey ışıkları altında B-2 ile uç. Başınla nişan al, alkışla ateş et.',
    description: 'Karlı dağlar ve fiyortlarla çevrili bir gökyüzünde B-2 pilotu ol. Baş hareketlerinle nişangâhı yönlendir, yeşil kilidi yakala ve alkışla füze gönder. Her imha 25 puan ve yüzde 10 kabiliyet artışı getirir.',
    vehicle: 'B-2', setting: 'Kuzey ışıklı fiyortlar', objective: 'Düşman uçaklarını imha et ve üç canını koru.',
    features: ['Baş hareketiyle nişan alma', 'İmha başına 25 puan ve %10 gelişim', 'Üç can ve kaçınılabilir düşman füzeleri'],
    keys: [['↑ ↓ / ← →', 'İrtifa ve yön'], ['G', 'Gaz ver'], ['Fare', 'Nişan al'], ['Tık / E', 'Füze fırlat']],
    gesture: 'Gövdenle uç, başını çevirerek nişan al. Ellerini açıp yeniden birleştirerek bir füze ateşle.'
  },
  {
    slug: 'nebula-wing', title: 'Nebula Wing', team: 'WINGLAB', date: '2026-11-01', time: '09:23', mode: 'airplane', genre: 'Uzay savaşı', image: 'nebula-wing.jpg', accent: '#7865a3',
    summary: 'Bulutsuların arasında çift ışınla savaş. Hedefi ortala, kilidi yakala.',
    description: 'Tek oyunculu görevde beş gemilik bir filoyla savaş. Çevrimiçi düelloda ikinci pilot katılınca geri sayım başlar. Uzayda yalnızca sen ve rakibin varsınız.',
    vehicle: 'Uzay aracı', setting: 'Bulutsu evreni', objective: 'Rakibinin gövdesini 0 HP’ye indir. Nişangâh yeşile döndüğünde el çırp veya X tuşuna bas.',
    features: ['Tek oyunculu görev ve çevrimiçi 1’e 1 düello', 'Her gemiye 100 HP, ışın başına 10 hasar', 'Çift ışın ve otomatik hedef kilidi'],
    keys: [['↑ ↓', 'Kol açısını ayarla'], ['← →', 'Yön değiştir'], ['G', 'Gaz ver'], ['X', 'Çift ışın ateşle']],
    gesture: 'Gövdeyle uçuş sırasında hedefi nişangâhın ortasına getir. Ellerini açıp çırparak iki ışın ateşle.'
  },
  {
    slug: 'nyan-duello', title: 'Nyan Cat Düellosu', team: 'Miyavlayan Keçiler', date: '2026-11-01', time: '10:20', mode: 'eagle', genre: 'Düello', image: 'nyan-duello.jpg', accent: '#bd6d96',
    summary: 'Gökkuşağını peşine tak. Reçel ve Çokokrem düellosuna katıl.',
    description: 'Tek başına Shadow Cat’e karşı uç veya çevrimiçi bir rakiple düelloya gir. İlk oyuncu kedisini seçer, diğer kedi ikinci oyuncuya kalır. Nyan Cat reçel, Shadow Cat Çokokrem fırlatır.',
    vehicle: 'Nyan Cat ve Shadow Cat', setting: 'Kozmik düello alanı', objective: 'Her kedi 5 dolu kalple başlar. Her isabet yarım kalp götürür. Rakibini 10 kez vur ve düelloyu kazan.',
    features: ['Tek oyunculu görev ve çevrimiçi düello', 'İlk oyuncuya kedi seçimi', 'Her tam kalp kaybında “Lülülü” sesi', 'Hasar alınca üç saniyelik miyav'],
    keys: [['W / S', 'Yüksel / alçal, bırakınca yüksekliğini koru'], ['B', 'Kanat çırp'], ['← →', 'Yön değiştir'], ['↑ ↓', 'Yavaşla / dalışa geç'], ['Boşluk', 'Ateş et'], ['P', 'Tek oyunculu oyunu duraklat']],
    gesture: 'Kollarını kaldırıp aşağı çırparak yüksel. Rakibe kilitlenince ellerini birleştirerek saldır.'
  },
  {
    slug: 'gokbey-teknofest', title: 'GÖKBEY TEKNOFEST', team: 'WINGLAB', date: '2026-11-01', time: '11:00', mode: 'airplane', genre: 'Parkur', image: 'gokbey-teknofest.jpg', accent: '#b45d4e',
    summary: 'GÖKBEY ile 15 geçidi aş veya çevrimiçi takipte pilotu durdur.',
    description: 'Tek başına kuleden havalan, coin topla ve kartallardan kaç. Çevrimiçi uçuşta ilk oyuncu pilot olur. İkinci oyuncu imha edici olarak parkurun karşı ucundan kalkar.',
    vehicle: 'GÖKBEY helikopteri', setting: 'TEKNOFEST alanı', objective: 'Pilot 15 geçidi tamamlarsa kazanır. İmha edici, pilota 5 kez isabet ettirerek veya helikopterine çarparak kazanır.',
    features: ['52 metrelik kuleden kalkış', '5,34 km boyunca 15 çift katlı geçit', 'İki oyunculu çevrimiçi takip', '5 coin ile kırmızı helikopter'],
    keys: [['W S / ↑ ↓', 'Yüksel / alçal'], ['A D / ← →', 'Yön değiştir'], ['G', 'Gaz ver'], ['Boşluk', 'İmha edici olarak ateş et veya tek oyunculu uçuşu duraklat'], ['R', 'Tek oyunculu uçuşu yeniden başlat']],
    gesture: 'Helikopter, WINGLAB uçak kontrollerini kullanır. Kollarınla yön ve irtifayı, öne eğilerek gazı kontrol et.'
  },
  {
    slug: 'duckrooms', title: 'Duckrooms', team: 'Youngmaster', date: '2026-11-01', time: '11:50', mode: 'eagle', genre: 'Kaçış', image: 'duckrooms.png', accent: '#9c8d48',
    summary: 'Bir kez havalan. Sarı odalardaki okları izle ve uzak çıkışa ulaş.',
    description: 'İlk çırpıştan sonra havada kalan küçük ördekle Backrooms odalarında uç. Kolay dönüşler ve geniş geçitlerle ilerle; çıkmaz odası olmayan labirentte duvarlardaki ÇIKIŞ oklarını takip et. Başlangıçtan 576 metrelik yolun arkasındaki yeşil çıkışa ulaşınca kazanırsın. Canavar ilk bölümden sonra görünür; her kurtuluşta %10 hızlanır, her iki kurtuluşta sayıları bir artar. Her 10 odadan birindeki kutudan 15 saniyelik rastgele güç al. Canavar varken kutular ona karşı koruma sağlar; duvara çarpmak uçuşu bitirmez.',
    vehicle: 'Sarı ördek', setting: 'Uzak çıkışlı Backrooms labirenti', objective: 'Okları takip ederek yeşil çıkışa ulaş; canavardan uzak dur.',
    features: ['Tek kalkıştan sonra sürekli havada kalma', 'Kolay dönüşler ve geniş geçitler', 'Her odada en az iki çıkış', 'Gerçek geçitlere yönlendiren duvar okları', '576 metrelik yolun sonunda kazanma çıkışı', 'Her kurtuluşta %10 hızlı, her iki kurtuluşta bir fazla canavar', 'Doğuşlarda %60 ön taraf olasılığı', 'Her 10 odada bir, 15 saniyelik rastgele güç kutusu', 'Canavara karşı dondurma, yavaşlatma ve kalkan'],
    keys: [['B / Boşluk', 'Kalkış / hızlan'], ['← →', 'Kolay yön değiştir'], ['↑ ↓', 'Yavaşla / alçal'], ['Esc', 'Duraklat / devam et']],
    gesture: 'İki kolunu kaldırıp bir kez birlikte çırparak kalk. Sonrasında yere inmezsin. Dönmek istediğin kolunu indir; kollarını eşitleyince o yönde düz devam et. Duvarlardaki çıkış oklarını izle.'
  },
  {
    slug: 'uranus-gorevi', title: 'Uranüs Görevi', team: 'Tatlıpatatesler', date: '2026-11-01', time: '13:56', mode: 'airplane', genre: 'Uzay yolculuğu', image: 'uranus-gorevi.jpg', accent: '#6a79b8',
    summary: 'Dünya’dan Uranüs’e üç dakika. İki portal, meteorlar ve UFO’lar.',
    description: 'Dünya’dan kalkıp gezegenleri görerek Uranüs’e doğru ilerle. Yön oklarını takip et, iki portaldan geç ve yoğunlaşan nebulalarda meteorlarla UFO saldırılarını lazerlerinle karşıla.',
    vehicle: 'Roket', setting: 'Dünya – Uranüs rotası', objective: 'Üç dakikalık yolculuğu tamamla; 10 hasar almadan Uranüs’e ulaş.',
    features: ['Üç dakikalık gezegen yolculuğu', 'İki portal ve üç uzay bölgesi', 'Meteor / UFO döngüsü ve lazer atışları'],
    keys: [['↑ ↓ / ← →', 'İrtifa ve yön'], ['G', 'Gaz ver'], ['Fare', 'Nişan al'], ['J / Tık', 'Lazer ateşle']],
    gesture: 'Kollarını yana açarak kalkış yap. Gövdeni öne eğerek hızlan ve kol hareketlerinle yön oklarını izle.'
  },
  {
    slug: 'hurkus-liberty', title: 'Hürkuş Özgürlük Savunması', team: 'Enderuntech', date: '2026-11-01', time: '15:28', mode: 'airplane', genre: 'Savunma', image: 'hurkus-liberty.png', accent: '#4c8d86', entry: 'mission.html',
    summary: 'New York üzerinde Hürkuş. Özgürlük Heykeli’ni koruma sırası sende.',
    description: 'Her 30 saniyede bir Özgürlük Heykeli’ne yaklaşan F-16’ları durdur. Hürkuş ile hedefe yönel, yeşil kilidi yakala ve ellerini birbirine dokundurarak güdümlü füzeni fırlat.',
    vehicle: 'Hürkuş', setting: 'New York limanı', objective: 'Heykel zarar görmeden 10 düşman uçağını imha et.',
    features: ['30 saniyede bir gelen F-16 saldırısı', 'El temasıyla güdümlü füze', '10 imhada zafer, heykele çarpmada kayıp'],
    keys: [['↑ ↓ / ← →', 'İrtifa ve yön'], ['G', 'Gaz ver'], ['X', 'Kilitli hedefe füze at'], ['Boşluk', 'Duraklat / devam et']],
    gesture: 'Gövdenle uçuşu kontrol et. Yeşil hedef kilidi oluşunca ellerini birbirine dokundurarak ateşle.'
  },
  {
    slug: 'bermuda-f35', title: 'Bermuda F-35', team: 'Minyonlar', date: '2026-11-01', time: '16:17', mode: 'airplane', genre: 'Hayatta kalma', image: 'bermuda-f35.jpg', accent: '#657b8c',
    summary: 'Şeytan Üçgeni’nde bir F-35. Fırtınanın içinden çıkmak için 15 saniyen var.',
    description: 'Dev bir girdabın üzerinde, yıldırımların arasından uç. Her 15 saniyede oluşan kırmızı bölgeyi zamanında terk et ve sudan sıçrayan köpekbalıklarını atlat. Üç temas ya da bir yıldırım uçuşu bitirir.',
    vehicle: 'F-35', setting: 'Bermuda Şeytan Üçgeni', objective: 'Kırmızı bölgelerden kaç, irtifanı koru ve hayatta kal.',
    features: ['15 saniyelik kırmızı tehlike bölgeleri', 'Dev girdap ve yıldırımlar', 'Üç temasta kaybettiren köpekbalıkları'],
    keys: [['↑ ↓', 'Yüksel / alçal'], ['← →', 'Yön değiştir'], ['G', 'Gaz ver'], ['Boşluk', 'Duraklat / devam et']],
    gesture: 'Kollarını kanat gibi açık tut. Öne eğilerek gaz ver, tek kolunu indirerek tehlikeli bölgeden uzaklaş.'
  }
];

export const modeLabel = mode => mode === 'eagle' ? 'Kuş mekaniği' : 'Uçak mekaniği';
export const dayLabel = date => date === '2026-10-31' ? '31 Ekim · Cumartesi' : '1 Kasım · Pazar';
