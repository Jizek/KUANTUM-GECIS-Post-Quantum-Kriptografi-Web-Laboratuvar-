# PDF temasının ilk uyarlaması

6 Ekim 2026 tarihinde origin/main (ce5796a) incelendi. Ekip, ML-DSA-65 HTTP API ve web ekranını eklemişti; arayüz koyu renkli ve üst sekmeliydi. KUANTUM_GECIS_UI_UX_Tasarim_Dosyasi.pdf içindeki açık tema uygulanmamıştı.

## Bu adımda uygulananlar

- Lacivert (#101A2E) sol menü ve Kuantum Geçiş marka alanı.
- Açık (#F3F6FB) sayfa arka planı, beyaz kartlar ve koyu (#172033) metin.
- Mor (#5869DD) birincil butonlar ve turkuaz vurgular.
- Mevcut KEM, hibrit şifreleme, ML-DSA ve karşılaştırma ekranları için tema.
- Mobilde iki sütunlu menü, tek sütunlu formlar ve kartlar.
- Chart.js etiketleri, grid ve tooltip için açık tema renkleri.

Tema ayrı theme.css dosyasındadır. Mevcut CSS yerleşimi ve işlevsel HTML element kimlikleri korunmuştur. Backend ve kriptografi kodu değiştirilmemiştir.

## Doğrulama

- Tarayıcıda masaüstü KEM ve ML-DSA ekranları görsel olarak kontrol edildi.
- 390 piksel genişlikte ML-DSA sekme geçişi kontrol edildi; yatay sayfa taşması yoktu.
- JavaScript node --check ile doğrulandı.
- git diff --check temizdi.

Görsel önizleme statik yerel sunucuda yapıldı; bu adımda HTTP kripto işlemleri yeniden çalıştırılmadı.

## Tam PDF ekran akışı — ikinci adım

Genel Bakış, Yeni Deney, Karşılaştırmalar, Deney Geçmişi ve Raporlar ekranları eklendi. Mevcut KEM, ML-DSA, hibrit şifreleme ve RSA karşılaştırma ekranları İnteraktif Laboratuvar bölümünde korunmuştur.

Yeni deney akışı `/api/v1/experiments/run` endpoint'ini kullanır. Yalnızca seçilen ML-KEM-512/768/1024 veya ML-DSA-65 algoritmalarını çalıştırır, her tekrarın doğruluğunu kontrol eder ve ortalama C motoru işlem sürelerini döndürür. Algoritma başına 1 ısınma turu ortalamaya dahil edilmez. Ortam modu `/api/v1/experiments/environment` üzerinden alınır; mock sonuçlar arayüzde ve raporlarda işaretlenir.

Profil seçimi ölçüm yöntemini değiştirmez: Dengeli ve Hız toplam ortalama süreye, Boyut açık anahtar boyutuna göre sıralar. Eski RSA/ML-KEM benchmark endpoint'i korunmuştur; o endpoint API/UDS dahil süre ölçer ve yeni motor içi sürelerle birebir karşılaştırılmamalıdır.

## Geçmiş ve raporlar

- Tamamlanan ve başarısız deneyler bu tarayıcının localStorage alanında saklanır.
- En fazla son 100 kayıt tutulur; başka ekip üyelerine veya cihazlara otomatik aktarılmaz.
- Geçmişte arama, aile ve durum filtresi vardır.
- Geçmişten bir deney açılıp grafik ve metrik tablosu görüntülenebilir.
- Raporlar JSON ve CSV olarak indirilebilir.
- Yazdır / PDF Kaydet butonu tarayıcının yazdırma ekranını açar.
- Anahtarlar, ortak sır, imza içeriği ve mesajlar geçmişe veya raporlara kaydedilmez.

## Tasarımdaki örnekler ve mevcut destek

PDF'deki 24 deney, örnek süreler ve örnek ortam özellikleri sabit gerçek veri olarak kullanılmamıştır. Yeni kurulum boş geçmişle açılır; sayaçlar tamamlanan gerçek deneylerden hesaplanır.

Classic McEliece, SLH-DSA, Falcon ve ML-DSA-44/87 desteklenmediği için seçilemez. Bellek tüketimi ve ağ yükü ölçülmez; arayüz ve raporlar bu sınırlamayı açıkça belirtir. Bu arayüz çalışması yeni algoritma veya kaynak ölçüm altyapısı eklemez.

## Kullanım

1. `docker compose up -d --build` ile gerçek motoru başlatın.
2. `http://localhost:8000` adresinde Yeni Deney'i açın.
3. Aile, algoritma, profil ve tekrar sayısını seçin.
4. Deneyi çalıştırın; sonuç Karşılaştırmalar ve Deney Geçmişi'ne eklenir.
5. Raporlar ekranından indirin veya PDF olarak yazdırın.

## Kontroller

- Yeni API: seçilen algoritmalar, aile uyumu, sınırlar, doğruluk hatası ve payload dışa aktarılmaması test edildi.
- Python test paketi: 31 passed, 5 skipped.
- CI kurallarıyla Ruff lint ve format kontrolleri çalıştırıldı.
- JavaScript sözdizimi Node ile kontrol edildi.
- Korunan gerçek HTTP/UDS entegrasyon testleri: 5 passed.
- Gerçek motorlu yeni KEM endpoint'inde üç algoritmanın boyutları ve doğruluk sonuçları kontrol edildi.
- Tarayıcıdan gerçek KEM ve ML-DSA deneyleri çalıştırıldı.
- Sayfa yenilendikten sonra kayıtların ve sayaçların korunduğu, geçmiş aile filtresinin çalıştığı görüldü.
- JSON ve CSV raporları indirildi, içerikleri dosyadan doğrulandı.
- 390 piksel mobil görünümde menü aç/kapat ve geçmiş kartları kontrol edildi; yatay sayfa taşması yoktu.

PDF kaydı tarayıcının yazdırma penceresinden kullanıcı tarafından yapılır; sunucu ayrı PDF dosyası üretmez.
