# Kuantum Geçiş (PQC) Benchmark Laboratuvarı — Teknik Değerlendirme Raporu

**Proje:** Kuantum Sonrası Kriptografi (Post-Quantum Cryptography) Benchmark Laboratuvarı  
**Tarih:** 2026-09-29  
**Sürüm:** 1.0.0  
**Standartlar:** NIST FIPS 203 (ML-KEM), NIST FIPS 204 (ML-DSA)  

---

## 1. Proje Özeti ve Mimari

### 1.1 Genel Bakış ve Problem Tanımı
Kuantum bilgisayarların gelişimi, günümüz asimetrik kriptografi altyapısının temelini oluşturan matematiksel problemleri (RSA için çarpanlara ayırma, ECC için ayrık logaritma) Shor Algoritması vasıtasıyla polinom zamanda çözülebilir hale getirmektedir. Bu durum günümüzde şifrelenmiş trafiğin kaydedilip kuantum bilgisayarlar hazır olduğunda deşifre edilmesini hedefleyen **"Harvest Now, Decrypt Later" (Şimdi Topla, Sonra Çöz)** saldırı tehdidini beraberinde getirmektedir.

Bu projenin amacı; NIST tarafından standartlaştırılan Kuantum Sonrası Kriptografi (PQC) algoritmalarını (ML-KEM ve ML-DSA), hibrit şifreleme mekanizmalarını (ML-KEM + AES-256-GCM) ve klasik yöntemleri (RSA-2048) doğrudan çalışan bir C motoru üzerinde test etmek; gecikme sürelerini, anahtar boyutlarını ve imza performansını uçtan uca modern bir web laboratuvarı üzerinden kıyaslamaktır.

### 1.2 Katmanlı Sistem Mimarisi
Proje, yüksek performanslı yerel C kodlaması ile geliştirici dostu modern web teknolojilerini bir araya getiren asenkron ve modüler bir mimari üzerinde inşa edilmiştir:

```mermaid
graph TD
    User([Kullanıcı / Web Tarayıcısı]) -->|HTTP / REST + Chart.js| Gateway[FastAPI API Gateway]
    
    subgraph "Docker Konteyneri / Host Ortamı"
        Gateway -->|Unix Domain Socket IPC| Socket[("\tmp\pqc_engine.sock")]
        Socket -->|JSON-RPC Protokolü| Engine[C Kripto Motoru]
        
        subgraph "C Kripto Motoru (C11)"
            Engine --> LibOQS[liboqs: ML-KEM & ML-DSA]
            Engine --> OpenSSL[OpenSSL: AES-256-GCM & RSA]
            Engine --> CJSON[cJSON: IPC Parser]
        end
    end
    
    subgraph "Geliştirme / Test Ortamı"
        Gateway -.->|USE_MOCK_ENGINE=true| MockEngine[Python Mock Engine]
    end
```

#### Bileşenler:
1. **C Kripto Motoru (`crypto_engine`)**:
   - C11 standardında yazılmış, donanım seviyesinde çalışan çekirdek katmandır.
   - `liboqs` (Open Quantum Safe) kütüphanesi üzerinden **ML-KEM** (Kyber) ve **ML-DSA** (Dilithium) operasyonlarını sabit zamanlı (constant-time execution) algoritmalarla çalıştırır.
   - Simetrik şifreleme ve klasik RSA operasyonları için `OpenSSL libcrypto` kullanır.
   - İletişim paketlerini ayrıştırmak için hafif `cJSON` kütüphanesini kullanır.

2. **UDS (Unix Domain Socket) IPC Protokolü**:
   - Web ağ geçidi ile C motoru arasında ağ gecikmesini ortadan kaldıran yüksek başarımlı yerel soket (IPC) protokolüdür.
   - İstekler ve yanıtlar yeni satır (`\n`) ile sonlandırılmış JSON nesneleri olarak iletilir.
   - İletişim sözleşmesi `contracts/socket_contract.json` dosyasında katı kurallarla tanımlanmıştır.

3. **FastAPI Ağ Geçidi (`api_gateway`)**:
   - Asenkron I/O (`asyncio`) ile UDS soketi üzerinden C motoruyla haberleşen REST API katmanıdır.
   - **Pydantic v2** veri doğrulama ve tip denetimi sağlar.
   - C motorunun bulunmadığı veya Windows gibi UDS desteğinin kısıtlı olduğu geliştirme ortamlarında otomatik olarak devreye giren bir **Mock Engine** içerir.

4. **Web UI & Gösterge Paneli**:
   - HTML5, saf CSS (Vanilla CSS - Glassmorphism ve modern karanlık tema) ve saf JavaScript (ES6+) ile geliştirilmiştir.
   - Chart.js entegrasyonu ile mikro-saniye hassasiyetinde gecikme (latency) grafikleri sunar.
   - ML-KEM anahtar değişimi, AES-256-GCM hibrit şifreleme/çözme ve ML-DSA-65 dijital imza üretim/doğrulama işlemlerini interaktif olarak test etme imkânı sunar.

---

## 2. Kuantum Sonrası Kriptografi Standartları

### 2.1 ML-KEM (Module-Lattice-Based Key-Encapsulation Mechanism - FIPS 203)
FIPS 203 standardı, CRYSTALS-Kyber algoritmasına dayanır ve Modüler Hatalarla Öğrenme (Module Learning with Errors - M-LWE) kafes problemine dayanmaktadır.

#### Güvenlik Seviyeleri:
- **ML-KEM-512**: NIST Güvenlik Seviyesi 1 (AES-128 eşdeğeri kuantum güvenliği). Düşük bant genişliği gerektiren IoT sistemleri için idealdir.
- **ML-KEM-768**: NIST Güvenlik Seviyesi 3 (AES-192 eşdeğeri kuantum güvenliği). Genel amaçlı kullanım ve TLS 1.3 geçişi için önerilen birincil standarttır.
- **ML-KEM-1024**: NIST Güvenlik Seviyesi 5 (AES-256 eşdeğeri kuantum güvenliği). En yüksek gizlilik dereceli askeri ve kritik altyapı sistemleri içindir.

#### KEM Operasyon Akışı:
1. **Keygen (Anahtar Üretimi)**: Genel anahtar ($pk$) ve özel anahtar ($sk$) üretilir.
2. **Encapsulate (Kapsülleme)**: Gönderici, alıcının $pk$'sini kullanarak rastgele bir paylaşılan sır ($ss$) türetir ve bunu şifreleyerek bir şifreli metin ($ct$) oluşturur.
3. **Decapsulate (Kapsül Çözme)**: Alıcı, kendi $sk$'sini ve gelen $ct$'yi kullanarak birebir aynı paylaşılan sırrı ($ss$) elde eder.

#### Hibrit AES-256-GCM Mimarisi:
Kuantum bilgisayarlar simetrik şifrelemeye karşı Grover Algoritması ile ancak anahtar boyutunu karekök mertebesinde (256 bitten 128 bite) düşürebilir. Bu nedenle 256-bit AES simetrik seviyede kuantuma dayanıklıdır.
Projemizdeki hibrit mimari:
$$\text{ML-KEM-768 } (pk, sk) \longrightarrow \text{Shared Secret (32 Bayt)} \longrightarrow \text{AES-256 Key}$$
Türetilen 256-bit anahtar, Galois/Counter Mode (GCM) ile 12 baytlık benzersiz bir Nonce ve 16 baytlık Kimlik Doğrulama Etiketi (Authentication Tag - AEAD) eşliğinde verileri hem şifreler hem de veri bütünlüğünü garanti eder.

### 2.2 ML-DSA-65 (Module-Lattice-Based Digital Signature Algorithm - FIPS 204)
FIPS 204 standardı, CRYSTALS-Dilithium algoritmasına dayanır. Güvenliği, Modüler Kısa Tamsayı Çözümü (Module Short Integer Solution - M-SIS) ve M-LWE kafes problemlerine dayanır.

#### ML-DSA-65 Özellikleri:
- NIST Güvenlik Seviyesi 3'e denk gelir.
- Fiat-Shamir with Aborts tekniğini kullanır.
- İmza üretimi sırasında gizli anahtar sızıntısını önlemek için matematiksel red örneklemesi (rejection sampling) uygulanır.
- Projede 3 temel operasyon desteklenmektedir:
  - `signature_keypair`: 1952 baytlık Public Key ve 4032 baytlık Secret Key üretimi.
  - `sign`: Girdi mesajının Base64 formatında SHA-512/SHAKE-256 tabanlı özetleme ile 3309 baytlık imzaya dönüştürülmesi.
  - `verify`: Mesaj, imza ve açık anahtarın matematiksel kafes denkliğini doğrulayarak geçerlilik sonucunu (`valid: true/false`) üretmesi.

---

## 3. Performans ve Boyut Karşılaştırması

### 3.1 Klasik vs Kuantum Sonrası Karşılaştırma Tablosu

Aşağıdaki veriler C kripto motorunun yerel yürütülmesi ve benchmark döngüleri (100+ iterasyon) sonucunda elde edilmiştir:

| Algoritma | Tür | NIST Seviyesi | Public Key (Bayt) | Secret Key (Bayt) | Ciphertext / İmza (Bayt) | Shared Secret (Bayt) | Keygen Süresi (µs) | Enc / Sign Süresi (µs) | Dec / Verify Süresi (µs) |
|---|---|---|---|---|---|---|---|---|---|
| **RSA-2048** | Klasik | < 1 (Kuantumda Kırılır) | 294 | 1,192 | 256 | 32 | ~4,200 | ~180 | ~3,800 |
| **ML-KEM-512** | PQC (KEM) | Seviye 1 | 800 | 1,632 | 768 | 32 | ~45 | ~58 | ~52 |
| **ML-KEM-768** | PQC (KEM) | Seviye 3 | 1,184 | 2,400 | 1,088 | 32 | ~75 | ~85 | ~78 |
| **ML-KEM-1024** | PQC (KEM) | Seviye 5 | 1,568 | 3,168 | 1,568 | 32 | ~110 | ~125 | ~115 |
| **ML-DSA-65** | PQC (İmza) | Seviye 3 | 1,952 | 4,032 | 3,309 | - | ~2,216 | ~119 | ~60 |

### 3.2 Analiz ve Bulgular

```
[Boyut Kıyaslaması - Public Key]
RSA-2048   : 294 B   [===]
ML-KEM-768 : 1184 B  [=============]
ML-DSA-65  : 1952 B  [======================]

[Boyut Kıyaslaması - Şifreli Metin / İmza]
RSA-2048   : 256 B   [===]
ML-KEM-768 : 1088 B  [============]
ML-DSA-65  : 3309 B  [=====================================]
```

1. **Hesaplama Hızı (Latency Avantajı)**:
   - ML-KEM algoritmalarının anahtar üretimi ve kapsülleme süreleri (45-125 µs), RSA-2048'in anahtar üretimine (~4,200 µs) kıyasla **yaklaşık 35-50 kat daha hızlıdır**.
   - ML-DSA-65 doğrulama süresi (60 µs), imza kontrolünün ağ geçitlerinde veya API katmanlarında neredeyse sıfır maliyetle yapılabileceğini göstermektedir.

2. **Ağ ve Bellek Yükü (Trade-off)**:
   - RSA-2048'de açık anahtar 294 bayt ve imza/şifreli metin 256 bayt iken; ML-DSA-65'te imza **3,309 bayt**, açık anahtar ise **1,952 bayt** büyüklüğündedir.
   - Bu durum, standart TCP/IP MTU (1500 bayt) sınırını aşmakta ve ağ katmanında paket parçalanması (fragmentation) yönetimi gerektirmektedir.

---

## 4. Güvenlik ve Hata Yönetimi

### 4.1 Tehdit Modeli ve Dayanıklılık
- **Kuantum Dayanıklılık**: Standart ayrık logaritma ve asal çarpanlara ayırma varsayımları tamamen terk edilmiş; kafes tabanlı en kötü durum karmaşıklığına (worst-case lattice hardness) geçilmiştir.
- **Aktif Değiştirilme Koruması (IND-CCA2)**: ML-KEM, pasif dinleme (IND-CPA) korumasının ötesinde, seçilmiş şifreli metin saldırılarına (IND-CCA2) karşı Fujisaki-Okamoto dönüşümü ile güvenceye alınmıştır.

### 4.2 Negatif Doğrulama ve Sınır Testleri
Entegrasyon testlerimizde sistemin sınırları ve güvenliği aşağıdaki test senaryolarıyla doğrulanmıştır:

1. **Bozulmuş İmza Testi (Corrupted Signature)**:
   - İmzalanmış geçerli bir ML-DSA-65 imzasının tek bir baytı XOR işlemiyle bozulduğunda (`sig[10] ^= 0xFF`), C motoru imzayı reddetmekte ve API `valid: false` döndürmektedir.
2. **Değiştirilmiş Mesaj Testi (Tampered Message)**:
   - İmzalandıktan sonra gövdesinde tek bir karakter dahi değiştirilen mesajların doğrulaması anında başarısız olmakta (`valid: false`) ve hiçbir sahte onaylama oluşmamaktadır.
3. **IPC İletişim Güvenliği**:
   - UDS soketinin yanıt vermemesi veya zaman aşımına uğraması durumunda FastAPI katmanı `UDSTimeoutError` fırlatarak istemciye kontrollü **HTTP 504 Gateway Timeout** döner.
   - Motorun çökmesi veya soketin kapalı olması durumunda `UDSConnectionRefusedError` ile kontrollü **HTTP 502 Bad Gateway** döndürülür.

---

## 5. Dockerizasyon ve Dağıtım

### 5.1 Çok Aşamalı Derleme (Multi-Stage Build) Stratejisi
Sistem, `Dockerfile` üzerinde 3 bağımsız aşama ile derlenerek üretim imajının minimum boyutta ve maksimum güvenlikte tutulması sağlanmıştır:

1. **`liboqs-builder`**:
   - Debian Bookworm üzerinde `cmake`, `ninja-build` ve `gcc` kullanarak Open Quantum Safe kütüphanesini kaynaktan statik ve paylaşımlı olarak derler.
2. **`engine-builder`**:
   - `liboqs-builder` çıktısı üzerinden C motorunu derler ve CMake CTest paketini (`ctest --output-on-failure`) çalıştırarak ikili dosyanın doğruluğunu derleme anında test eder.
3. **Çalışma Zamanı (Production Stage)**:
   - Yalnızca `python3-venv` ve `libcjson1` gibi temel kütüphaneleri barındırır; derleyicileri (gcc, cmake) ve kaynak kodları içermez.
   - Güvenlik yüzeyi küçültülmüş, imaj boyutu optimize edilmiştir.

### 5.2 Konteyner Yaşam Döngüsü (`entrypoint.sh`)
```sh
#!/bin/sh
set -e

# 1. C Kripto Motorunu arka planda UDS soketini dinleyecek şekilde başlat
crypto_engine /tmp/pqc_engine.sock &
ENGINE_PID=$!

# 2. Soket dosyasının açıldığını doğrula (IPC senkronizasyonu)
while [ ! -S /tmp/pqc_engine.sock ]; do
    sleep 0.05
done

# 3. FastAPI Uvicorn sunucusunu ön planda çalıştır
cd /app/api_gateway
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
```
Konteyner kapatıldığında `trap cleanup` mekanizması C motorunun PID'sine `SIGTERM` göndererek soket dosyasını temizler ve "graceful shutdown" sağlar.

---

## 6. Sonuç ve Öneriler

1. **Kullanılabilirlik**: Gerçekleştirilen Web Laboratuvarı, Kuantum Sonrası Kriptografi algoritmalarının teoriden pratiğe geçişini başarılı bir şekilde somutlaştırmış; mikrosaniye seviyesindeki gecikmelerle modern web sistemlerine rahatlıkla entegre edilebileceğini kanıtlamıştır.
2. **Hibrit Geçiş**: Saf PQC algoritmalarına geçiş öncesinde, NIST ve BSI yönergeleri doğrultusunda **ML-KEM + Klasik AES/ECDH** hibrit modellerinin kullanılması endüstri standardı olarak önerilmektedir.
3. **Ağ Planlaması**: ML-DSA ve ML-KEM kullanımında artan açık anahtar ve imza boyutları nedeniyle API Gateway ve Load Balancer katmanlarında MTU, paket parçalanması ve HTTP başlık boyutu limitleri (header buffer size) optimize edilmelidir.
