# Kuantum Geçiş (PQC) Benchmark Laboratuvarı — Sunum Hazırlığı ve Slayt Rehberi

**Doküman Adı:** `docs/SUNUM_HAZIRLIGI.md`  
**Proje:** Kuantum Sonrası Kriptografi (Post-Quantum Cryptography) Benchmark Laboratuvarı  
**Hedef Kitle:** Akademik Jüri, Teknik Değerlendiriciler, Siber Güvenlik ve Kriptografi Mühendisleri  
**Tahmini Sunum Süresi:** 15 - 20 Dakika (10 dk Sunum + 5 dk Canlı Demo + 5 dk Soru-Cevap)  

---

## 0. Sunum Başlığı, Proje Ekibi ve Amacı

- **Sunum Başlığı:** Kuantum Tehdidine Karşı Geleceğin Güvenliği: NIST FIPS 203 (ML-KEM) ve FIPS 204 (ML-DSA) Tabanlı Kuantum Sonrası Kriptografi Laboratuvarı
- **Kısa Başlık:** PQC Benchmark Lab — Post-Quantum Cryptography Transition
- **Proje Amacı:**  
  Geleneksel açık anahtarlı kriptografiyi (RSA/ECC) tehdit eden kuantum bilgisayarlara karşı NIST'in 2024 yılında nihai standart olarak yayınladığı **FIPS 203 (ML-KEM)** anahtar kapsülleme ve **FIPS 204 (ML-DSA)** dijital imza mekanizmalarını; C seviyesinde yüksek başarımlı bir kripto motoru (`liboqs`), Unix Domain Socket (UDS) IPC protokolü, FastAPI ağ geçidi ve modern interaktif bir web laboratuvarı eşliğinde uçtan uca somutlaştırmak, kıyaslamak ve doğrulamak.

---

## Slayt 1: Giriş ve Motivasyon

### Slayt İçeriği:
- **Kuantum Tehdidi ve Kriptografik Kriz:**
  - Klasik asimetrik kriptografi (RSA, ECC, Diffie-Hellman), çarpanlara ayırma ve ayrık logaritma problemlerinin klasik bilgisayarlar için üstel zamanda çözülmesine dayanır.
  - **Shor Algoritması (1994):** Yeterli kübit sayısına sahip bir kuantum bilgisayarda bu problemleri polinom zamanda ($\mathcal{O}((\log N)^3)$) çözer.
- **"Harvest Now, Decrypt Later" (HNDL) Tehdidi:**
  - Tehdit aktörleri kritik devlet, finans ve sağlık verilerini bugünden kaydetmekte; kriptoanalitik kuantum bilgisayarlar (CRQC) geliştirildiğinde geriye dönük olarak deşifre etmeyi planlamaktadır.
  - Bu nedenle kuantum güvenliğine geçiş geleceğin değil, **bugünün acil ihtiyacıdır**.
- **NIST Post-Quantum Standardizasyonu (Ağustos 2024):**
  - FIPS 203: ML-KEM (Module-Lattice-Based Key-Encapsulation Mechanism)
  - FIPS 204: ML-DSA (Module-Lattice-Based Digital Signature Algorithm)
  - FIPS 205: SLH-DSA (Stateless Hash-Based Digital Signature Algorithm)

> **Konuşmacı Notu (Speaker Note):**  
> *"Değerli jüri üyeleri, kriptografi dünyası tarihinin en radikal paradigma değişimlerinden birini yaşıyor. Kuantum bilgisayarlar henüz RSA-2048'i kıracak seviyede olmasa da, 'Harvest Now, Decrypt Later' saldırıları nedeniyle şu an internet üzerinden akan şifreli verilerimiz geleceğe dönük risk altındadır. Bu çalışmada NIST'in en son yayınladığı FIPS 203 ve FIPS 204 standartlarını saf teoriden çıkarıp çalışan, donanım seviyesinde benchmark edilen interaktif bir laboratuvara dönüştürdük."*

---

## Slayt 2: Proje Mimarisi

### Slayt İçeriği:
- **Katmanlı Mikroservis & IPC Mimarisi:**
  - Güvenlik ve performans için dillerin güçlü yanları birleştirildi: Kriptografik işlemler için **C11**, web servisleri için **FastAPI (Python)**, görselleştirme için **Modern Vanilla JS**.
- **Mimari Akış Şeması:**

```mermaid
graph LR
    UI[Web UI / Chart.js Dashboard] -->|REST API| API[FastAPI Gateway]
    API -->|UDS JSON-RPC| Engine[C Kripto Motoru]
    Engine --> LibOQS[liboqs: FIPS 203 & 204]
    Engine --> OpenSSL[OpenSSL: AES-256-GCM & RSA]
```

- **UDS (Unix Domain Socket) IPC Protokolü:**
  - TCP/IP ağ yığınındaki TCP el sıkışması, paketleme ve gecikmeleri baypas eder.
  - Çekirdek (Kernel) seviyesinde bellek kopyalaması ile mikro-saniyenin altında IPC maliyeti sağlar.
  - JSON-RPC benzeri sıkı sözleşme (`contracts/socket_contract.json`).
- **Geliştirici Dostu Mock Engine:**
  - Windows geliştirme ortamlarında UDS yokluğunda otomatik devreye giren tam uyumlu simülasyon motoru.

> **Konuşmacı Notu:**  
> *"Sistemimizi tasarlarken tek bir monolit yerine hibrit bir IPC mimarisi tercih ettik. Kriptografik operasyonların bellek yönetimi ve sabit zamanlı (constant-time) yürütülmesi için C11 ve Open Quantum Safe kütüphanesini kullandık. Web API katmanında ise asenkron yapısıyla öne çıkan FastAPI'yi Unix Domain Socket üzerinden C motorumuza bağladık."*

---

## Slayt 3: Kuantum Sonrası Şifreleme — ML-KEM ve Hibrit AES-256-GCM

### Slayt İçeriği:
- **ML-KEM (FIPS 203 - CRYSTALS-Kyber):**
  - **Matematiksel Temel:** Modüler Hatalarla Öğrenme (Module-LWE) kafes problemi.
  - **Güvenlik Düzeyleri:**
    - ML-KEM-512 (Seviye 1 - IoT ve kısıtlı bant genişliği)
    - ML-KEM-768 (Seviye 3 - Genel TLS 1.3 / Kurumsal Geçiş Standardı)
    - ML-KEM-1024 (Seviye 5 - Kritik askeri / diplomatik altyapılar)
- **KEM Yaşam Döngüsü:**
  - `Keygen` $\to$ `Encapsulate` $\to$ `Decapsulate`
- **Neden Hibrit Kriptosistem?**
  - PQC algoritmaları henüz gençtir; klasik simetrik standartlar (AES) ise rüştünü ispatlamıştır.
  - Grover Algoritması simetrik anahtarları sadece $\sqrt{N}$ oranında zayıflatır; dolayısıyla **AES-256 kuantumda bile 128-bit güvenlik sunar**.
- **Hibrit Tasarımımız:**
  $$\text{ML-KEM-768 Shared Secret (32 Bayt)} \xrightarrow{\text{Direct Key}} \text{AES-256-GCM} \ (12\text{B Nonce} + 16\text{B Auth Tag})$$
  Hem kuantum dayanıklı anahtar takası hem de kimlik doğrulamalı (AEAD) simetrik veri şifreleme.

> **Konuşmacı Notu:**  
> *"PQC'ye geçişte en güvenli yol 'Hibrit' yaklaşımdır. Laboratuvarımızda ML-KEM-768 ile taraflar arasında 32 baytlık ortak bir sır (Shared Secret) oluşturuluyor ve bu sır doğrudan AES-256-GCM anahtarı olarak kullanılarak gerçek veriler şifreleniyor. Bu sayede hem veri gizliliği hem de 16 baytlık GCM etiketiyle veri bütünlüğü garanti ediliyor."*

---

## Slayt 4: Kuantum Sonrası Dijital İmza — ML-DSA-65 (FIPS 204)

### Slayt İçeriği:
- **ML-DSA (FIPS 204 - CRYSTALS-Dilithium):**
  - **Matematiksel Temel:** Fiat-Shamir with Aborts ve Modüler Kısa Tamsayı Çözümü (Module-SIS).
  - Yan kanal saldırılarına (Side-Channel Attacks) ve gizli anahtar sızıntılarına karşı red örneklemesi (rejection sampling).
- **ML-DSA-65 Parametreleri:**
  - **NIST Seviye 3 Güvenlik:** Kuantum altında 192-bit klasik eşdeğeri kırılmazlık.
  - **Public Key (Açık Anahtar):** 1,952 Bayt
  - **Secret Key (Gizli Anahtar):** 4,032 Bayt
  - **Signature (Dijital İmza):** 3,309 Bayt
- **Web Laboratuvarındaki 3 Aşamalı Akış:**
  1. `signature_keypair`: FIPS 204 uyumlu açık/gizli anahtar üretimi.
  2. `sign`: Düz metin mesajının Base64 üzerinden deterministik/rastgele imzalanması.
  3. `verify`: Açık anahtar ve imza doğrulaması ile matematiksel bütünlük teyidi.

> **Konuşmacı Notu:**  
> *"İmza tarafında NIST FIPS 204 ML-DSA-65 algoritmasını hayata geçirdik. Klasik dijital imzalara göre en çarpıcı fark anahtar ve imza boyutlarında ortaya çıkıyor: 3309 baytlık imza boyutu, klasik 64 baytlık Ed25519'a kıyasla belirgin şekilde büyüktür. Ancak işlem süresi açısından olağanüstü hızlıdır."*

---

## Slayt 5: Performans, Karşılaştırma ve Analiz

### Slayt İçeriği:
- **Performans Karşılaştırma Tablosu:**

| Metrik | RSA-2048 | ML-KEM-512 | ML-KEM-768 | ML-KEM-1024 | ML-DSA-65 |
|---|---|---|---|---|---|
| **Public Key (B)** | 294 | 800 | 1,184 | 1,568 | 1,952 |
| **Ciphertext / İmza (B)** | 256 | 768 | 1,088 | 1,568 | 3,309 |
| **Keygen Süresi (µs)** | ~4,200 | ~45 | ~75 | ~110 | ~2,216 |
| **Enc / Sign Süresi (µs)** | ~180 | ~58 | ~85 | ~125 | ~119 |
| **Dec / Verify Süresi (µs)** | ~3,800 | ~52 | ~78 | ~115 | ~60 |

- **Temel Çıkarımlar ve Analiz:**
  1. **Hız Kazancı:** ML-KEM anahtar üretimi RSA'ya göre **~50 kat daha hızlıdır**. Decapsulation işlemi RSA Decryption'a göre **~48 kat daha hızlıdır**.
  2. **Doğrulama Performansı:** ML-DSA-65 doğrulama süresi **60 mikrosaniye** seviyesindedir. Sunucular saniyede on binlerce imzayı rahatlıkla doğrulayabilir.
  3. **Boyut Maliyeti (Bant Genişliği):** PQC algoritmalarında anahtarlar ve imzalar kilobayt seviyesindedir. Bu durum MTU (1500 bayt) sınırını aşmakta ve ağ paket parçalanması (fragmentation) optimizasyonunu zorunlu kılmaktadır.

> **Konuşmacı Notu:**  
> *"Buradaki en kritik mühendislik bulgusu 'Hız - Boyut Takası'dır (Latency vs Bandwidth Trade-off). ML-KEM ve ML-DSA işlemci süresi olarak klasik RSA'yı ezip geçmekte, mikrosaniyeler mertebesinde çalışmaktadır. Ancak ağ üzerinden iletilen paket boyutları katbekat artmaktadır. Bu durum geleceğin ağ protokolleri ve TLS el sıkışmaları için mimari bir dönüm noktasıdır."*

---

## Slayt 6: Canlı Demo Akışı (Adım Adım)

### Demo Senaryosu:
1. **Adım 1: KEM Operasyonları & Paylaşılan Sır**
   - *"Generate Keypair"* butonuna tıklanır $\to$ 1184 bayt PK ve 2400 bayt SK anında üretilir (~75 µs).
   - *"Encapsulate"* $\to$ 1088 bayt Ciphertext ve 32 bayt Shared Secret türetilir.
   - *"Decapsulate"* $\to$ Alıcı tarafında birebir aynı 32 baytlık Shared Secret elde edilir.
2. **Adım 2: Karşılaştırmalı Benchmark & Canlı Grafik**
   - 100 iterasyonluk benchmark başlatılır.
   - Chart.js üzerinde RSA-2048 ile ML-KEM-512/768/1024 arasındaki devasa fark grafik üzerinde gösterilir.
3. **Adım 3: Hibrit Veri Şifreleme (AES-256-GCM)**
   - Giriş kutusuna gizli bir metin yazılır (örn: *"Kuantum Geçiş Laboratuvarı Gizli Verisi"*).
   - *"Şifrele"* butonuna basılır $\to$ ML-KEM Kapsülleme + AES-GCM şifreleme gerçekleşir. Nonce, Tag, KEM CT ve AES CT görselleştirilir.
   - *"Çöz"* butonuna basılır $\to$ Şifreli veri başarıyla çözülür ve yeşil vurguyla ekrana gelir.
4. **Adım 4: ML-DSA-65 İmzalama ve Negatif Test (Güvenlik Doğrulaması)**
   - *"Generate Keypair"* $\to$ 1952B PK ve 4032B SK üretilir.
   - Mesaj yazılıp *"Sign"* butonuna basılır $\to$ 3309 baytlık imza üretilir ve doğrulama kutularına otomatik doldurulur.
   - *"Verify"* butonuna basılır $\to$ **✅ Signature Valid (İmza Geçerli)** rozeti parlar.
   - **Negatif Test (Canlı Hata Gösterimi):** Mesajdaki tek bir harf değiştirilir veya imza kutusundan bir karakter silinir $\to$ *"Verify"* butonuna basıldığında anında **❌ Signature Invalid (İmza Geçersiz)** uyarısı çıkar.

> **Konuşmacı Notu:**  
> *"Şimdi sistemimizi canlı olarak çalışırken görelim. Tarayıcımız doğrudan Docker içerisindeki C kripto motoruyla konuşuyor. Bakın, geçerli imzada anında 'Signature Valid' onayını alıyoruz. Şimdi mesajın sonuna tek bir nokta ekliyorum ve tekrar doğrula diyorum: Sistem matematiksel kafes denkliği bozulduğu için imzayı derhal reddediyor."*

---

## Slayt 7: Güvenlik, Hata Yönetimi ve Dağıtım

### Slayt İçeriği:
- **Güvenlik Mimarisi:**
  - IND-CCA2 güvenliği (seçilmiş şifreli metin saldırılarına tam dayanıklılık).
  - C motorunda tampon aşımı (buffer overflow) korumaları ve kontrollü bellek temizliği (`OQS_MEM_cleanse`).
- **Kapsamlı Hata Yönetimi:**
  - IPC kopmalarında `UDSTimeoutError` (HTTP 504) ve `UDSConnectionRefusedError` (HTTP 502) haritalaması.
  - JSON şeması doğrulama hatalarında Pydantic v2 422 denetimi.
- **Dockerizasyon & Çok Aşamalı Derleme (Multi-Stage Build):**
  - `Stage 1 (liboqs-builder)`: liboqs'in Ninja ve C11 ile kaynaktan derlenmesi.
  - `Stage 2 (engine-builder)`: C kripto motoru derlemesi ve derleme anında CTest birim testleri.
  - `Stage 3 (Runtime)`: Derleme araçlarından arındırılmış, hafif ve güvenli Debian Bookworm tabanı.
- **`entrypoint.sh` Yaşam Döngüsü:**
  - C motoru ile UDS soketinin başlatılması $\to$ IPC senkronizasyonu $\to$ FastAPI Uvicorn sunucusu $\to$ Graceful Shutdown (`SIGTERM`).

> **Konuşmacı Notu:**  
> *"Endüstriyel seviyede bir proje için sadece algoritmaların çalışması yetmez; dağıtımın da güvenli olması gerekir. Çok aşamalı Docker mimarimiz sayesinde derleme araçları nihai imaja sızmaz; C motoru derlenirken CTest testlerinden geçmeyen hiçbir kod imaja dahil edilmez."*

---

## Slayt 8: Sonuç, Gelecek Planları ve Soru-Cevap

### Slayt İçeriği:
- **Proje Çıktıları:**
  - NIST FIPS 203 ve FIPS 204 standartlarının uçtan uca çalışan yerli/açık kaynak laboratuvarı tamamlandı.
  - Hibrit şifreleme ve dijital imza işlevselliği mikrosaniye hassasiyetinde ölçüldü.
- **Gelecek Çalışmalar:**
  - FIPS 205 (SLH-DSA / SPHINCS+) durumsuz özet tabanlı imza algoritmasının motora eklenmesi.
  - TLS 1.3 hibrit anahtar değişimi (`X25519Kyber768Draft00`) proxy entegrasyonu.
  - Donanım hızlandırma (AVX2, AVX-512 ve ARM NEON talimat kümeleri) testleri.

---

### Olası Jüri Soruları ve Stratejik Yanıtlar (Cheat-Sheet)

#### S1: *"Neden saf PQC yerine hibrit şifreleme (ML-KEM + AES) kullandınız?"*
> **Yanıt:** *"NIST ve Avrupa siber güvenlik ajansı ENISA'nın geçiş dönemi için birincil tavsiyesi hibrit modellerdir. ML-KEM algoritmaları henüz matematiksel olarak çok yenidir ve olası bir matematiksel açık çıkması durumunda tek başına savunmasız kalınabilir. Hibrit modelde paylaşılan sır hem kuantum hem de klasik simetrik standartlarla harmanlanarak çift katmanlı ('defense-in-depth') garanti sağlanır."*

#### S2: *"ML-DSA'nın imza boyutu (3309 bayt) internet protokollerinde ne gibi sorunlara yol açar?"*
> **Yanıt:** *"Standart Ethernet MTU boyutu 1500 bayttır. 3309 baytlık bir imza, açık anahtarla birlikte tek bir TCP paketine sığmaz ve paket parçalanmasına (fragmentation) sebep olur. Bu durum özellikle UDP tabanlı DNSSEC protokollerinde ve kısıtlı IoT cihazlarında paket düşmelerine yol açabilir. Çözüm olarak TCP tampon boyutlarının ve ağ geçitlerinin PQC boyutlarına göre güncellenmesi gerekmektedir."*

#### S3: *"C motoru ile FastAPI arasında neden HTTP veya gRPC yerine Unix Domain Socket (UDS) tercih ettiniz?"*
> **Yanıt:** *"Aynı sunucu/konteyner içerisinde TCP/IP yığınını çalıştırmak fazladan soket kuyrukları, TCP el sıkışmaları ve bağlam değişimleri (context switch) getirir. UDS ise çekirdek seviyesinde doğrudan bellek tamponu üzerinden çalıştığı için ağ katmanı yükünü sıfıra indirir; mikrosaniyelik kripto işlemlerimizde gecikmeyi en aza indirger."*

#### S4: *"Kuantum bilgisayarlar AES-256'yı kırabilir mi?"*
> **Yanıt:** *"Hayır. Kuantum bilgisayarlar için simetrik şifrelemeye yönelik en bilinen saldırı Grover Algoritmasıdır. Grover algoritması arama uzayını karekök mertebesinde hızlandırır ($\mathcal{O}(\sqrt{N})$). Bu durum 128-bitlik bir anahtarı 64-bit seviyesine indirerek kırılabilir kılarken; 256-bitlik AES anahtarını 128-bit güvenlik seviyesine çeker. 128-bitlik bir güvenlik seviyesi ise kuantum bilgisayarlar dahil evrendeki tüm hesaplama gücüyle kaba kuvvet (brute-force) ile kırılamayacak kadar büyüktür."*
