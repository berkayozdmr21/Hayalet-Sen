<p align="center">
  <img src="docs/banner.png" alt="Hayalat Sen" width="720">
</p>

<h1 align="center">Hayalat Sen</h1>

<p align="center">
  <b>Geçmişin bugüne yardım eder.</b><br>
  Zamanla oynayan, reklamsız, çevrimdışı bir mobil bulmaca oyunu.
</p>

<p align="center">
  <img alt="Seviye" src="https://img.shields.io/badge/seviye-200-15302B?style=flat-square">
  <img alt="Boss" src="https://img.shields.io/badge/boss-10-E2562B?style=flat-square">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Android%20%7C%20iOS-EFA81B?style=flat-square">
  <img alt="Teknoloji" src="https://img.shields.io/badge/HTML5%20canvas-Capacitor-3B6FD4?style=flat-square">
  <img alt="Lisans" src="https://img.shields.io/badge/lisans-Apache--2.0-509A52?style=flat-square">
</p>

---

## Oyun nedir?

Her turda yaptığın hamleler bir **hayalete** dönüşür. Sonraki turda hayalet aynı hamleleri birebir tekrar eder, sen de yeni bir tur başlatırsın. Hayaletler plakaların üstünde bekleyerek kapıları senin için açık tutar. Çıkışa ulaşmak için geçmişinle iş birliği yapmak gerekir.

<p align="center">
  <img src="docs/screenshots/baglar.jpg" alt="Ağlar bölümü" width="220">
  &nbsp;
  <img src="docs/screenshots/boss.jpg" alt="Boss: rakip botla bölünmüş ekran" width="220">
  &nbsp;
  <img src="docs/screenshots/seviyeler.jpg" alt="Seviye listesi" width="220">
</p>

## Özellikler

- **200 seviye, 10 bölüm.** Her bölüm 20 seviyedir ve kendi içinde gittikçe zorlaşır.
- **Üç çizgi:** kapılar, ışınlanma halkaları ve ikisinin iç içe geçtiği *ağlar*.
- **Hamle sınırı.** Tüm hayaletlerin hamleleri toplanır. Sınırı aşan seviye sayılmaz, hedef hamle altında kalırsan 3 yıldız alırsın.
- **Boss.** Her bölümün 20. seviyesinde ekran ikiye bölünür, rakip bot aynı haritayı oynar. Onu daha az adımla geçmen gerekir. Rakibin kaç hamle yapacağı sürpriz.
- **Hesap yok, reklam yok, internet gerekmez.**
- Tek parmakla kaydırarak oynanır.

## Nasıl oynanır?

| Hareket | Mobil | Klavye |
| --- | --- | --- |
| Yürü | Kaydır ya da dokun | Ok tuşları / WASD |
| Bekle | Bekle düğmesi | Boşluk / X |
| Hayalet bırak | Hayalet Bırak düğmesi | Enter / G |
| Geri al | Geri düğmesi | Z / Backspace |
| Turu baştan başlat | Tur Başı düğmesi | R |

- **Plaka** (renkli daire) üstünde biri durdukça aynı renkteki kapılar açık kalır.
- **Işınlanma halkası** çiftler halinde bulunur. Birine girersin, eşinden çıkarsın. Hayaletler de ışınlanır.
- Dolu bir kapı, içinde biri varken kapanmaz.
- Duvara çarpmak zaman geçirmez.

## Bölümler

| # | Bölüm | Çizgi |
| --- | --- | --- |
| 1 | Kapılar I | Kapılar |
| 2 | Işınlanma I | Işınlanma |
| 3 | Ağlar I | Ağlar |
| 4 | Kapılar II | Kapılar |
| 5 | Işınlanma II | Işınlanma |
| 6 | Ağlar II | Ağlar |
| 7 | Kapılar III | Kapılar |
| 8 | Işınlanma III | Işınlanma |
| 9 | Ağlar III | Ağlar |
| 10 | Büyük Final | Hepsi bir arada |

Bir bölümün boss'unu geçince sıradaki bölüm açılır.

## Teknik yapı

```
www/            Oyunun kendisi (HTML5 canvas, saf JavaScript)
  sim.js          Çizimden bağımsız oyun motoru + çözücü (node ile test edilir)
  game.js         Çizim, animasyon, kontroller, ses, arayüz
  levels.js       Üretilmiş 200 seviye (elle düzenlenmez)
tools/
  gen_levels.js   Seviye üretici: rastgele harita + çözüm + zorluk doğrulaması
  make_icons.js   Simge ve açılış ekranı üretimi
tests/verify.js   200 seviyenin tamamını doğrular
android/          Capacitor Android projesi
assets/, docs/    Görseller
store/            Mağaza metinleri ve gizlilik politikası
```

Seviyeler elle çizilmez. Üretici bir harita kurar, çözücüyle en az hamleli çözümü bulur ve seviyeyi ancak şu koşullar sağlanırsa kabul eder:

- Çözülebilir olmalı.
- Planlanan sayıdan **daha az hayaletle çözülememeli**.
- Hedef hamle sayısı o bölümün zorluk bandında olmalı.
- Harita ekrana sığmalı.

Boss seviyelerinde bot, ideal çözümün son turuna 2-3 bekleme ekleyerek oluşturulur.

## Geliştirme

Oyunu tarayıcıda çalıştırmak için `www` klasörünü herhangi bir statik sunucuyla aç:

```bash
python -m http.server 8123 --directory www
```

Seviyeleri yeniden üretip doğrulamak için:

```bash
node tools/gen_levels.js     # www/levels.js dosyasını yazar (~15 sn)
node tests/verify.js         # 200 seviyenin tamamını doğrular
```

### Android

```bash
npm install
npx cap sync android
cd android
./gradlew assembleDebug      # android/app/build/outputs/apk/debug/
```

Gereken: Node.js, Java 21 ve Android SDK.

## Yol haritası

- [x] 200 seviye ve boss'lar
- [x] Android paketi
- [ ] Google Play yayını
- [ ] iOS paketi ve App Store yayını
- [ ] Takılanlar için ipucu sistemi

## Lisans

[Apache-2.0](LICENSE) · © Berkay Özdemir
