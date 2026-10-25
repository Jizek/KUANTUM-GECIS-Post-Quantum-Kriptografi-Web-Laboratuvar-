Türkçe | [English](README.en.md)

<p align="center">
  <img src="api_gateway/static/img/logo-mark.png" width="96" alt="KUANTUM GEÇİŞ logosu">
  <br>
  <strong>KUANTUM GEÇİŞ</strong>
  <br>
  Post-kuantum kriptografi web laboratuvarı
  <br><br>
  <a href="https://github.com/yigitctr/KUANTUM-GECIS-Post-Quantum-Kriptografi-Web-Laboratuvar-/actions/workflows/ci.yml">
    <img src="https://github.com/yigitctr/KUANTUM-GECIS-Post-Quantum-Kriptografi-Web-Laboratuvar-/actions/workflows/ci.yml/badge.svg" alt="CI durumu">
  </a>
</p>

<p align="center">
  <a href="docs/images/en/benchmark.png"><img src="docs/images/en/benchmark.png" alt="KUANTUM GEÇİŞ Benchmark ekranı: RSA-2048 ile ML-KEM-512/768/1024 arasında uçtan uca API gecikme karşılaştırması, gerçek motor etkin" width="900"></a>
  <br><sub>RSA-2048 ile ML-KEM varyantlarının gerçek motor üzerindeki uçtan uca API gecikme karşılaştırması (bu ekran görüntüsü İngilizce arayüzü göstermektedir)</sub>
</p>

---

**Bu proje bir araştırma ve kıyaslama aracıdır; üretim ortamı kriptografisi için tasarlanmamıştır.**

---

## İçindekiler

- [Nedir](#nedir)
- [Ekran görüntüleri](#ekran-görüntüleri)
- [Özellikler](#özellikler)
- [Desteklenen algoritmalar](#desteklenen-algoritmalar)
- [Docker ile hızlı başlangıç](#docker-ile-hızlı-başlangıç)
- [Nasıl kullanılır](#nasıl-kullanılır)
- [Mimari](#mimari)
- [Proje yapısı](#proje-yapısı)
- [Docker olmadan yerel geliştirme](#docker-olmadan-yerel-geliştirme)
- [API genel bakış](#api-genel-bakış)
- [Ölçüm notları](#ölçüm-notları)
- [Testler ve CI](#testler-ve-ci)
- [Kısıtlar](#kısıtlar)
- [Ekip ve roller](#ekip-ve-roller)
- [Teşekkür ve referanslar](#teşekkür-ve-referanslar)

## Nedir

KUANTUM GEÇİŞ, ML-KEM ve ML-DSA gibi NIST standardize post-kuantum kriptografi algoritmalarını RSA-2048 ile anahtar boyutu, şifreli metin boyutu, imza boyutu ve işlem süresi eksenlerinde tekrarlanabilir biçimde karşılaştıran bir web laboratuvarıdır. Ölçümler bir Docker konteyneri içinde derlenen gerçek bir C motoru (liboqs) üzerinde ya da geliştirme amacıyla yapılandırılan bir mock motor üzerinde çalışır. Deney sonuçları tarayıcının `localStorage` deposunda tutulur; sunucu tarafında kalıcı veri saklanmaz.

## Ekran görüntüleri

<table>
  <tr>
    <td width="50%">
      <a href="docs/images/tr/overview.png"><img src="docs/images/tr/overview.png" width="100%" alt="Genel Bakış ekranı"></a>
      <br><strong>Genel Bakış</strong>
      <br>Toplam deney sayısı, test edilen algoritmalar ve son karşılaştırmanın özeti.
    </td>
    <td width="50%">
      <a href="docs/images/tr/new-experiment.png"><img src="docs/images/tr/new-experiment.png" width="100%" alt="Yeni Deney ekranı"></a>
      <br><strong>Yeni Deney</strong>
      <br>Algoritma ailesi, algoritmalar, çalışma profili ve tekrar sayısı yapılandırma formu.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="docs/images/tr/comparison.png"><img src="docs/images/tr/comparison.png" width="100%" alt="Karşılaştırma ekranı"></a>
      <br><strong>Karşılaştırma</strong>
      <br>Deney sonuçlarının grafiksel ve metrik bazlı detaylı karşılaştırması.
    </td>
    <td width="50%">
      <a href="docs/images/tr/dsa.png"><img src="docs/images/tr/dsa.png" width="100%" alt="ML-DSA-65 İmza ekranı"></a>
      <br><strong>ML-DSA-65 İmza</strong>
      <br>Adım adım anahtar çifti üretimi, mesaj imzalama ve imza doğrulama akışı.
    </td>
  </tr>
</table>

## Özellikler

- KEM ailesi: ML-KEM-512, ML-KEM-768 ve ML-KEM-1024 için anahtar çifti üretimi, kapsülleme ve kapsül açma.
- İmza ailesi: ML-DSA-65 için anahtar çifti üretimi, mesaj imzalama ve imza doğrulama.
- Hibrit akış: ML-KEM-768 anahtar mutabakatı ile türetilen ortak sırrı AES anahtarı olarak kullanan AES-256-GCM şifreleme ve çözme.
- Kıyaslama: RSA-2048 (Python `cryptography` kütüphanesi, `time.perf_counter_ns`) ile ML-KEM-512, ML-KEM-768 ve ML-KEM-1024 arasında uçtan uca API gecikmesi karşılaştırması.
- Deney modülü: ML-KEM ve ML-DSA-65 için yapılandırılabilir tekrar sayısı ve çalışma profiliyle çoklu algoritma deneyi, sonuç karşılaştırması ve geçmiş filtreleme.
- Raporlama: tamamlanan deneylerin JSON ve CSV olarak dışa aktarılması, yazdırma görünümü.
- Türkçe ve İngilizce dil desteği.
- Motor durumu rozeti: sağ üst başlıkta yeşil "Gerçek motor · liboqs" veya sarı "Mock modu" rozetini gösterir.

## Desteklenen algoritmalar

| Algoritma | Standart | NIST güvenlik seviyesi | Durum | Mevcut işlemler |
| :--- | :--- | :--- | :--- | :--- |
| ML-KEM-512 | FIPS 203 | Seviye 1 | Destekleniyor | Kıyaslama ve deney modülü |
| ML-KEM-768 | FIPS 203 | Seviye 3 | Destekleniyor | Kıyaslama, deney modülü, KEM laboratuvarı, hibrit şifreleme |
| ML-KEM-1024 | FIPS 203 | Seviye 5 | Destekleniyor | Kıyaslama ve deney modülü |
| ML-DSA-65 | FIPS 204 | Seviye 3 | Destekleniyor | Deney modülü ve DSA laboratuvarı |
| AES-256-GCM | SP 800-38D | 256-bit | Destekleniyor | Hibrit şifreleme akışı (bağımsız uç nokta değil) |
| RSA-2048 | PKCS#1 v2.2 | 112-bit eşdeğeri | Destekleniyor | Yalnızca kıyaslama karşılaştırması |
| Classic McEliece | — | — | Desteklenmiyor | Bu sürümde desteklenmiyor |
| SLH-DSA | — | — | Desteklenmiyor | Bu sürümde desteklenmiyor |
| ML-DSA-44 / ML-DSA-87 | FIPS 204 | Seviye 2 / 5 | Desteklenmiyor | Bu sürümde desteklenmiyor |
| Falcon | — | — | Desteklenmiyor | Bu sürümde desteklenmiyor |

`/api/v1/kem` uç noktaları (`/keypair`, `/encapsulate`, `/decapsulate`) yalnızca ML-KEM-768 ile çalışır. ML-KEM-512 ve ML-KEM-1024 yalnızca `/api/v1/benchmark/run` ve `/api/v1/experiments/run` uç noktalarında kullanılabilir.

## Docker ile hızlı başlangıç

Depo henüz herkese açık değilse klonlama için kimlik bilgisi gerekmektedir:

```bash
git clone https://github.com/yigitctr/KUANTUM-GECIS-Post-Quantum-Kriptografi-Web-Laboratuvar-.git
cd KUANTUM-GECIS-Post-Quantum-Kriptografi-Web-Laboratuvar-
```

Projeyi derleyip arka planda başlatmak için:

```bash
docker compose up --build -d
```

veya eski Compose sürümlerinde:

```bash
docker-compose up --build -d
```

İlk derleme sırasında liboqs kaynaktan derlenir ve bu işlem birkaç dakika sürebilir. Servis hazır olduğunda tarayıcıdan şu adrese erişin:

```text
http://localhost:8000
```

Sayfa yüklendiğinde sağ üst başlık alanında yeşil "Gerçek motor · liboqs" rozeti görünür. Bu rozet, `/tmp/pqc_engine.sock` soketi üzerinden derlenen C motoruna erişildiğini doğrular. `docker-compose.yml` dosyasında `USE_MOCK_ENGINE=false` ve `SOCKET_PATH=/tmp/pqc_engine.sock` ortam değişkenleri açıkça atanmıştır.

Servisi durdurmak için:

```bash
docker compose down
```

## Nasıl kullanılır

1. Tarayıcıda `http://localhost:8000` adresini açın.
2. Sol kenar çubuğunda **Yeni Deney** sekmesine tıklayın.
3. Algoritma ailesini (Anahtar kapsülleme (KEM) veya Dijital imza) ve karşılaştırmak istediğiniz algoritmaları seçin.
4. Tekrar sayısını girin (ilk deney için 10 önerilir) ve çalışma profilini seçin.
5. **DENEYİ BAŞLAT** düğmesine tıklayın; deney tamamlandığında otomatik olarak **Karşılaştırmalar** ekranına yönlendirilirsiniz.
6. **Deney Geçmişi** sekmesinde önceki deneylere göz atabilir, arama ve filtre uygulayabilirsiniz.
7. **Raporlar** sekmesinde tamamlanmış bir deney seçerek JSON veya CSV olarak indirebilirsiniz.
8. **Anahtar Kapsülleme** sekmesinde ML-KEM-768 anahtar çifti üretimi, kapsülleme ve kapsül açma işlemlerini adım adım deneyebilirsiniz.
9. **Hibrit Şifreleme** sekmesinde ML-KEM-768 + AES-256-GCM hibrit akışını uçtan uca test edebilirsiniz.
10. **ML-DSA-65 İmza** sekmesinde anahtar çifti üretimi, mesaj imzalama ve imza doğrulama işlemlerini deneyebilirsiniz.

## Mimari

```mermaid
flowchart LR
    subgraph Client["İstemci"]
        Browser["Web Tarayıcısı (SPA: JS / CSS / HTML)"]
    end

    subgraph Container["Tek Docker Konteyneri"]
        Gateway["FastAPI API Gateway (Python 3.12 / Uvicorn)"]
        Socket[("Unix Domain Socket\n/tmp/pqc_engine.sock")]
        Engine["C Kripto Motoru (crypto_engine)"]
        LibOQS["liboqs"]
        OpenSSL["OpenSSL (EVP AES-256-GCM)"]
    end

    Browser -- "HTTP / REST (JSON)" --> Gateway
    Gateway -- "Satır sonu ayrılmış JSON (Base64)" --> Socket
    Socket --> Engine
    Engine --> LibOQS
    Engine --> OpenSSL
```

Sistem tek bir Docker konteyneri içinde çalışacak şekilde tasarlanmıştır. FastAPI tabanlı API Gateway web arayüzünü sunar ve gelen istekleri doğrular. Gateway ile yerel C kripto motoru arasındaki iletişim `/tmp/pqc_engine.sock` adresindeki Unix Domain Socket üzerinden satır sonu ayrılmış (`\n`) JSON mesajlarıyla yürütülür. Kriptografik anahtarlar, şifreli metinler ve imzalar soket üzerinde Base64 formatında aktarılır.

`USE_MOCK_ENGINE` ortam değişkeni `config.py` dosyasında varsayılan olarak `true` değerini almaktadır. `docker-compose.yml` bu değeri `false` olarak geçersiz kılar ve böylece konteyner her zaman gerçek C motorunu kullanır. Mock motoru seçmek için bu değişken `true` olarak ayarlanmalıdır; `uds_client.py` herhangi bir otomatik geri dönüş uygulamaz. `asyncio.open_unix_connection` yalnızca Linux ve macOS'ta çalıştığından gerçek C motoru yalnızca Linux veya Docker ortamında kullanılabilir.

## Proje yapısı

```text
.
├── .github/
│   └── workflows/
│       └── ci.yml               GitHub Actions CI iş akışı (lint ve test)
├── api_gateway/
│   ├── app/
│   │   ├── routers/
│   │   │   ├── benchmark.py     RSA-2048 ve ML-KEM kıyaslama uç noktası
│   │   │   ├── dsa.py           ML-DSA-65 imza uç noktaları
│   │   │   ├── experiments.py   Çoklu algoritma deney uç noktası ve ortam bilgisi
│   │   │   ├── hybrid.py        ML-KEM-768 + AES-256-GCM hibrit şifreleme uç noktaları
│   │   │   └── kem.py           ML-KEM-768 anahtar çifti, kapsülleme ve kapsül açma
│   │   ├── config.py            Pydantic ayar sınıfı (USE_MOCK_ENGINE, SOCKET_PATH)
│   │   ├── main.py              FastAPI uygulama giriş noktası ve istisna yöneticileri
│   │   ├── mock_engine.py       Geliştirme ve test için Python tabanlı simülasyon motoru
│   │   ├── schemas.py           Pydantic istek ve yanıt modelleri
│   │   └── uds_client.py        Unix Domain Socket asenkron istemcisi
│   ├── static/
│   │   ├── css/theme.css        Arayüz tema stilleri
│   │   ├── img/                 Logo görselleri
│   │   └── js/
│   │       ├── dashboard.js     KEM, DSA, hibrit ve kıyaslama laboratuvarı mantığı
│   │       ├── i18n.js          Türkçe ve İngilizce dil sözlüğü ve dil değiştirme
│   │       └── laboratory.js    Deney, karşılaştırma, geçmiş ve rapor mantığı
│   ├── templates/
│   │   └── index.html           Jinja2 tek sayfa uygulama şablonu
│   └── requirements.txt         Python paket bağımlılıkları
├── contracts/
│   └── socket_contract.json     Gateway ile C motoru arasındaki soket protokol sözleşmesi
├── crypto_engine/
│   ├── CMakeLists.txt           CMake derleme ve CTest hedef tanımları
│   ├── include/                 C başlık dosyaları (server.h, pqc_kem.h, pqc_signature.h, aes_gcm.h)
│   ├── src/                     C kaynak dosyaları (main, server, pqc_kem, pqc_signature, aes_gcm)
│   └── tests/                   C birim test dosyaları (mlkem, mldsa, aes_gcm roundtrip)
├── docs/
│   ├── ARAYUZ_TEMA_UYARLAMASI.md    Arayüz tema notları
│   ├── SUNUM_HAZIRLIGI.md           Sunum hazırlık notu
│   └── TEKNIK_DEGERLENDIRME_RAPORU.md  Teknik değerlendirme raporu
├── tests/                       Pytest API ve entegrasyon testleri
├── Dockerfile                   Üç aşamalı Docker dosyası (liboqs, C motoru, Python çalışma ortamı)
├── docker-compose.yml           Tek servis konteyner yapılandırması
├── entrypoint.sh                Konteyner başlatma betiği (crypto_engine ve uvicorn)
└── pyproject.toml               Python proje meta verisi, Ruff ve Pytest yapılandırması
```

## Docker olmadan yerel geliştirme

Python bağımlılıklarını yükleyin:

```bash
pip install -r api_gateway/requirements.txt
```

Uygulamayı `api_gateway` dizininden başlatın:

```bash
cd api_gateway
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Bu komut `USE_MOCK_ENGINE` değişkenini ortamdan okur; bir değer atanmazsa `config.py` dosyasındaki varsayılan değer olan `true` uygulanır ve uygulama mock motor modunda çalışır. Arayüzde sarı "Mock modu" rozeti görünür ve işlemler gerçek C motoru yerine Python simülasyonuyla yanıtlanır.

`asyncio.open_unix_connection` Windows'ta mevcut olmadığından gerçek motor yalnızca Linux veya Docker ortamında çalışır. Windows'ta yerel geliştirme yapmak için `USE_MOCK_ENGINE=true` olmalıdır.

## API genel bakış

| Yöntem | Yol | Amaç |
| :--- | :--- | :--- |
| GET | `/` | Web laboratuvarı arayüzü |
| POST | `/api/v1/kem/keypair` | ML-KEM-768 anahtar çifti üretimi |
| POST | `/api/v1/kem/encapsulate` | ML-KEM-768 kapsülleme |
| POST | `/api/v1/kem/decapsulate` | ML-KEM-768 kapsül açma |
| POST | `/api/v1/dsa/keypair` | ML-DSA-65 imza anahtar çifti üretimi |
| POST | `/api/v1/dsa/sign` | ML-DSA-65 mesaj imzalama |
| POST | `/api/v1/dsa/verify` | ML-DSA-65 imza doğrulama |
| POST | `/api/v1/hybrid/encrypt` | ML-KEM-768 + AES-256-GCM hibrit şifreleme |
| POST | `/api/v1/hybrid/decrypt` | ML-KEM-768 + AES-256-GCM hibrit çözme |
| POST | `/api/v1/benchmark/run` | RSA-2048 ve ML-KEM (512, 768, 1024) kıyaslaması |
| GET | `/api/v1/experiments/environment` | Motor modu, platform ve mimari bilgisi |
| POST | `/api/v1/experiments/run` | Çoklu algoritma deney çalıştırma |

Etkileşimli şema belgesi için tarayıcıdan `/docs` (Swagger UI) veya `/redoc` (ReDoc) adresini ziyaret edin.

## Ölçüm notları

**İki farklı ölçüm yöntemi vardır; sonuçları birbirleriyle karşılaştırmayın.**

| | `/api/v1/benchmark/run` | `/api/v1/experiments/run` |
| :--- | :--- | :--- |
| Saat | `time.perf_counter_ns` (Python tarafı) | C motorunun döndürdüğü `execution_time_us` |
| Kapsam | Python kodu + soket + JSON + Base64 dahil uçtan uca API gecikmesi | Yalnızca C motorunun iç işlem süresi; JSON serileştirme, Base64 kodlama ve soket aktarımı hariç |
| RSA ölçümü | Python `cryptography` kütüphanesi ile yapılır | Mevcut değil |
| Isınma | Yok | Her algoritma için 1 ısınma turu; bu turun süresi ortalamaya dahil edilmez |
| Tekrar | Kullanıcının belirlediği `iterations` değeri | Kullanıcının belirlediği `iterations` değeri (1–1000) |

Tüm süreler mikrosaniye (µs) cinsindendir. Mock motor aktifken üretilen süreler simülasyon amaçlıdır ve gerçek performans verisi olarak kullanılamaz. Deney sonuçları tarayıcının `localStorage` deposunda saklanır; sunucu tarafında kalıcı veri tutulmaz. Bellek tüketimi ve gerçek ağ tüketimi bu sürümde ölçülmemektedir.

## Testler ve CI

### Python testleri

```bash
pytest tests/ -v
```

Kod standartları ve biçimlendirme denetimi:

```bash
ruff check api_gateway/ tests/
ruff format --check api_gateway/ tests/
```

### C motoru testleri

Aşağıdaki adımlar için liboqs, libcjson ve OpenSSL kurulu bir Linux ortamı gereklidir:

```bash
cmake -S crypto_engine -B crypto_engine/build -DCMAKE_BUILD_TYPE=Release
cmake --build crypto_engine/build
ctest --test-dir crypto_engine/build --output-on-failure
```

Bu komutlar `mlkem_roundtrip`, `aes_gcm_roundtrip` ve `mldsa_roundtrip` test hedeflerini çalıştırır. Aynı adımlar `Dockerfile` içindeki `engine-builder` aşamasında da yürütülür.

### Atlanan testler

- `tests/test_real_engine.py`: `RUN_REAL_ENGINE_TESTS=true` ve erişilebilir bir `PQC_API_URL` gerektiren gerçek motor entegrasyon testlerini içerir. Bu değişken atanmadan çalıştırıldığında testler atlanır.
- `tests/test_mldsa_uds.py`: `RUN_REAL_UDS_TESTS=true` ve doğrudan erişilebilir `/tmp/pqc_engine.sock` gerektiren bir UDS entegrasyon testi içerir. Bu değişken atanmadan çalıştırıldığında test atlanır. Unix Domain Socket gerektirdiğinden yalnızca Linux ortamında çalışır.

### GitHub Actions CI

`.github/workflows/ci.yml` dosyasındaki iş akışı `main` ve `dev` dallarına yapılan push ve pull request işlemlerinde `ubuntu-latest` üzerinde otomatik tetiklenir:

- `lint` adımı: Python 3.12 kurulumunun ardından `ruff check api_gateway/ tests/` ve `ruff format --check api_gateway/ tests/` komutlarını çalıştırır.
- `test` adımı (lint başarıyla tamamlandıktan sonra): `USE_MOCK_ENGINE=true` ortam değişkeniyle `pytest tests/ -v --tb=short` komutunu çalıştırır.

## Kısıtlar

- Performans ölçümleri doğrudan çalıştırılan ana bilgisayarın işlemci mimarisine, saat hızına ve anlık arka plan iş yüküne bağımlıdır.
- Konteyner sanallaştırma katmanı ve işletim sistemi soket kuyruğu süreleri `/api/v1/benchmark/run` ölçümlerine dahildir.
- `/api/v1/experiments/run` uç noktasında C motorunun iç `execution_time_us` değerleri kullanılır; JSON serileştirme ve Base64 kodlama maliyetleri bu değerlere dahil değildir.
- Bellek tüketimi ve gerçek ağ trafiği yükü bu sürümde ölçülmemektedir.
- KEM laboratuvarı (`/api/v1/kem`) yalnızca ML-KEM-768 ile çalışır; ML-KEM-512 ve ML-KEM-1024 bu uç noktadan erişilemez.

## Ekip ve roller

- **Yusuf Koşman** — Proje Mimarisi, API Gateway (FastAPI), Web Arayüzü (SPA), C Kripto Motoru Entegrasyonu ve Docker Mimarisi.
- **Emeç Yıldız** — C Kripto Motoru (liboqs & OpenSSL) Geliştirmesi, Algoritma Testleri ve Performans Ölçüm Modülleri.
- **Yiğit Çitören** — Veri Analizi, Deney ve Raporlama Senaryoları, Dokümantasyon ve Kalite Kontrol.

## Lisans

Bu proje [MIT Lisansı](LICENSE) kapsamında lisanslanmıştır. Eğitim, araştırma ve akademik kıyaslama amacıyla serbestçe kullanılabilir.

## Teşekkür ve referanslar

-**Tüga** — Projenin temel konsepti, fikir babalığı ve vizyoner katkıları için özel teşekkürler.
- [Open Quantum Safe (liboqs)](https://github.com/open-quantum-safe/liboqs) — Açık kaynak kuantum dirençli algoritma kütüphanesi ve C motoru altyapısı.
- [NIST FIPS 203 (ML-KEM)](https://csrc.nist.gov/pubs/fips/203/final) — Module-Lattice-Based Key-Encapsulation Mechanism Standardı.
- [NIST FIPS 204 (ML-DSA)](https://csrc.nist.gov/pubs/fips/204/final) — Module-Lattice-Based Digital Signature Standardı.
- [FastAPI](https://fastapi.tiangolo.com/) — Yüksek performanslı Python web çerçevesi ve asenkron API altyapısı.
