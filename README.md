# Semruk Player (v1.5.0)

**Semruk Player**, tarayıcı wrapper'ı olmadan doğrudan Spotify'ın resmi native istemci çekirdeği **Spotify Soloist** ve **Spotify Personal Web API** üzerinde çalışan kişisel Windows masaüstü Spotify istemcisidir.

## Özellikler
- **Obsidian Glass & Editorial Luxury Temaları:** Canlı albüm kapağından otomatik çıkarılan 3 tonlu renk atmosferiyle iki farklı amiral gemisi tema.
- **Sahne & Canlı Şarkı Sözleri (`L`):**
  - Bölünmüş Sahne ve tam ekran Sinema Sözler modu
  - Satıra tıklayarak şarkıyı o saniyeye sarma
  - **LRCLIB** (anahtarsız, ücretsiz LRC senkron) + isteğe bağlı **Spicy Lyrics API Key** (hece/karaoke senkron) + `lyrics.ovh` yedekleme + yerel disk önbelleği
- **Flagship Ana Sayfa:** Canlı Hero Bento Vitrin, Favori Sanatçılar, Bu Ayın Zirvesi, büyük kapaklı yatay liste ve albüm rafları.
- **10-Kapaklı Keşif Modu:** Sol (Beğen ❤️) / Sağ (Geç ✕) sonsuz deste, disk önbellekli kapaklar ve Soloist üzerinden otomatik nakarat önizleme.
- **Çift Liste Görünümü:** Klasik liste görünümü (`Mod 1`) ve 3D perspektif kapak karuseli (`Mod 2`).
- **Otomatik Uygulama Güncelleme:** GitHub Releases üzerinden yeni sürümleri otomatik kontrol eder ve tek tıkla kurup yeniden başlatır.

## Arkadaşına Göndermek ve Kullanım Rehberi
1. **Kurulum Dosyası:** `Semruk Player_1.5.0_x64-setup.exe` dosyasını kur.
2. **İlk Açılış Rehberi:** Uygulama ilk açıldığında yerleşik rehber adım adım şu linklerle kurulumu gösterir:
   - [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) üzerinden ücretsiz kişisel **Client ID** al (`Redirect URI`: `http://127.0.0.1:8888/callback`).
   - Aynı panelden kendi **Soloist API Key**'ini al.
   - Telefon veya masaüstü Spotify uygulamasından Connect cihazı olarak **Semruk Player**'ı bir kez seç.
   -*(İsteğe bağlı)* MergenCore hesabını bağla veya atla.

> **Güvenlik Notu:** Hiçbir Spotify veya Soloist anahtarı kaynak kodda yer almaz. Her kullanıcı kendi anahtarını yalnızca kendi bilgisayarındaki `AppData` klasöründe saklar.

## Geliştirici: Yeni Güncelleme Yayınlama (GitHub Actions)
1. GitHub reponuzda **Settings → Secrets and variables → Actions** altına `TAURI_SIGNING_PRIVATE_KEY` secret'ını ekleyin.
2. `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` ve `src/services/appUpdater.ts` içindeki sürüm numarasını (ör. `1.5.1`) güncelleyin.
3. Commit ve tag atın:
   ```bash
   git add .
   git commit -m "Release v1.5.1"
   git tag v1.5.1
   git push origin main --tags
   ```
   GitHub Actions otomatik olarak Windows setup `.exe`'sini ve `latest.json` dosyasını imzalayıp yayınlayacaktır.
