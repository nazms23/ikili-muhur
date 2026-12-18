# İkili Mühür — 2 Kişilik 3D Co-op Bulmaca Oyunu

Three.js ve **WebRTC (PeerJS)** kullanılarak geliştirilmiş, sunucu maliyeti olmadan tarayıcı üzerinden iki kişinin oda koduyla bağlanıp birlikte çözdüğü üstten bakış 3D bulmaca oyunu.

## Özellikler
- **Ücretsiz Online P2P Multiplayer:** 5 haneli oda kodu veya davet linkiyle doğrudan tarayıcıdan tarayıcıya bağlantı.
- **4 Özel Co-op Tapınak Bölümü:** Tek başına geçilemeyen ışık köprüleri, lazer kesiciler, renk kilitli faz bariyerleri, enerji küpleri ve eşzamanlı ikili mühürler.
- **Takım İletişimi:** Haritada tıklanan noktaya 3D işaret (Ping) bırakma ve hızlı konuşma balonları (`1`–`4`).
- **Esnek Test Modları:** Aynı bilgisayarda iki sekmede P2P test modu veya tek klavyede 2 kişi (`WASD` + `Yön Tuşları`, `Tab` ile geçiş).

## Yerelde Çalıştırma
Node.js kuruluysa:
```bash
node server.js
```
Ardından tarayıcıda `http://localhost:3080` adresini açın (veya Windows'ta `baslat.bat` dosyasına çift tıklayın).
