# ⚔️ RPG Crafter — Multi-System Tactical Cockpit & Campaign Hub

Çevrimdışı (offline-first) çalışabilen, **3D fizik simülasyonlu zar atıcılı**, **Supabase (Google girişi) bulut senkronizasyonlu ve çok oyunculu kampanyalı** ve **bildirimsel V3 kural motorlu** bağımsız modern **3.5e SRD (OGL 1.0a)** ve **PF1e (OGL 1.0a)** web uygulaması.

---

## 📜 Lisans & OGL 1.0a Bildirimi

Bu depoda yer alan `database/*.json` (**3.5e SRD — OGL 1.0a**) ve `database/pf1/*.json` (**PF1e — OGL 1.0a**) veri setleri **Open Game License Version 1.0a** kapsamında dağıtılır. Ayrıntılar ve atıflar için [OPEN_GAME_LICENSE.md](OPEN_GAME_LICENSE.md) ve [database/pf1/OPEN_GAME_LICENSE.md](database/pf1/OPEN_GAME_LICENSE.md) dosyalarına bakın.

---

## ⚡ Kurulum

1. **Projeyi Vercel'e aktarın:** depoyu fork'layın ve [Vercel Dashboard](https://vercel.com/new) üzerinden **Import** edin. `main` dalı Production'a çıkar.
2. **Supabase:** projenin URL ve anon anahtarı `supabase_auth.js` içindedir; Google girişi Supabase Auth ile çalışır (kullanılan üretim ve preview adresleri Supabase Auth Redirect URLs listesinde olmalıdır).
3. **Tabloları kurun:** Supabase **SQL Editor**'da birer kez çalıştırın (tekrar çalıştırmak zararsızdır):
   - `tools/supabase/campaign_packs.sql`: kampanyanın ortak kural DB'si (Campaign DB).
   - `tools/supabase/user_hub_state.sql`: kullanıcının kampanyaları ve notları (yalnızca sahibi okur/yazar).
4. **Kullanım:** Google ile giriş yapan her cihazda karakterler, kampanyalar ve kampanya notları otomatik eşitlenir. Giriş yapmadan "Run Locally (Offline Mode)" ile yalnızca tarayıcıda çalışır.

---

## 🌟 Öne Çıkan Özellikler

1. **⚡ Supabase Bulut Senkronizasyonu (`supabase_auth.js`):**
   - Karakterler (kendi `customEntries` / `customDb`'leriyle) `characters`, DM'in kampanyaları ve oyuncu üyelikleri `campaigns` / `campaign_members`, kampanyanın ortak kural paketleri `campaign_packs`, kullanıcının kampanyaları ve notları `user_hub_state` tablosunda tutulur; Realtime ile canlı güncellenir.
   - İnternet kesilse bile *Local-First* mimarisi sayesinde yerel tarayıcı belleğinde (`localStorage`) çalışmaya devam eder.
   - Elle yedek: karakter kâğıdında karakter / DB dışa aktarma, Hub'da **🏰 Campaign** dışa/içe aktarma (paketler, notlar, alt kampanyalar, karakterler).

2. **🤖 Rule Master AI & Rule Crafter (`rule_master.js`, `forge_sandbox.html`):**
   - Gemini modelleriyle serbest metin veya kural açıklamalarını kanonik Pure V3 (`schemaVersion: 3`) kural bloklarına (`effects[]`, `powers[]`, `modes[]`, `choices[]`) ayrıştırır.
   - Kullanıcıya özel / homebrew kurallar karakter bazlı `customEntries` veya ortak `campaign_packs` içinde izole tutulur; OGL veri setleri kirletilmez.

3. **⚡ 3D Fizik Simülasyonlu Animasyonlu Zar Atıcı (`dice3d.js`):**
   - Saldırı zarı (d20), hasar zarları (d6, d8), kayıt zarları (saves) ve beceri zarlarında (skills) ekranda gerçekçi dönme, sekme ve çarpışma fizikli 3D zarlar yuvarlanır.

4. **⚙️ Çoklu Ruleset Bildirimsel Kural Motoru (`rule_engine.js`, `rulesets/`):**
   - **Pluggable Ruleset Mimarisi:** 3.5e SRD (`rulesets/dnd35.js`) ve PF1e (`rulesets/pf1.js`) çekirdek mekanikleri izole eklentiler olarak çalışır.
   - **14 Vücut Yuvası (Body Slots) & Dinamik Ekipman:** Kuşanılan zırh, kalkan ve tılsımların bonuslarını otomatik hesaplar.
   - **Bonus İstifleme (Stacking Rules):** *Enhancement, Morale, Luck, Insight, Competence, Armor, Shield, Natural Armor, Deflection, Resistance* türündeki bonuslarda çakışmaları önleyip yalnızca en yükseğini (`Math.max`) alır; *Dodge* ve *Untyped* bonusları toplar.

---

## 📂 Dosya Mimarisi

- `index.html` / `character.html`: Responsive, sekmeli karakter kâğıdı; `hub.html`: kampanya ve karakter merkezi (Hub); `forge_sandbox.html`: Rule Crafter stüdyosu.
- `supabase_auth.js`: Google girişi, bulut tabloları ve Realtime abonelikleri.
- `campaign_db.js`: Campaign DB paketleri, kampanya bundle'ı ve Hub state birleştirmesi (saf fonksiyonlar).
- `rule_engine.js` & `rulesets/`: Pure Canonical V3 kural yorumlayıcısı ve ruleset eklentileri (`dnd35.js`, `pf1.js`).
- `rule_master.js`: Rule Master AI ve V3 kural ayrıştırıcı.
- `dice3d.js`: Three.js ile çalışan 3D fizik simülasyonlu zar atıcı katmanı.
- `database/`: OGL 1.0a **3.5e SRD** ve `database/pf1/` **PF1e (OGL 1.0a)** modüler veri paketleri.
- `webapp/`: Vercel dağıtımı için kök dosyalardan otomatik senkronize edilen çıktı dizini (`tools/verify_and_sync.js`).
