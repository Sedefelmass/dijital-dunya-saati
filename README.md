# 🌍 Dijital Dünya Saati

Dünyanın saatlerini canlı izleyen, iki ülkeyi kıyaslayan, ortak toplantı saati bulan ve saat konularında yapay zekâya soru sorulabilen bir web uygulaması.

**Canlı site:** https://sedefelmass.github.io/dijital-dunya-saati/
**Proje sunumu:** [sunum.pdf](sunum.pdf)

## Neden bu proje?

Farklı ülkelerle toplantı ya da arama planlarken saat farkını ve yaz saatini kafadan hesaplamak hataya açıktır. Örneğin Türkiye yıl boyu UTC+3'te kalırken New York yaz saatine geçince aradaki fark 8 saatten 7 saate iner. Dijital Dünya Saati bu hesabı tarihe göre kendisi yapar ve sonucu yazıyla açıklar.

## Özellikler

| Sayfa | Ne yapar? |
|---|---|
| **Saatler** | 18 ülkenin canlı saati; "API'den doğrula" ile gerçek saat API'siyle karşılaştırma |
| **Kıyasla** | İki ülkeyi yan yana karşılaştırır (saat farkı, mesai, uyku, yaz saati) ve sonucu cümlelerle yazar. İstenen tarih ve saat seçilebilir |
| **Toplantı Planlayıcı** | 2–5 ülke için herkese uygun saatleri bulur, planı veritabanına kaydeder, paylaşılabilir link üretir. Kaydedilen toplantılar sayfada listelenir |
| **Alarm** | Seçilen ülkenin saatine göre alarm; takvime (.ics) aktarma |
| **Gün Doğumu ve Batımı** | Seçilen tarihte 18 ülkenin gün doğumu ve batımı, gün uzunluğu |
| **Geri Sayım** | Ülke saatine göre geri sayım (ör. Tokyo'da yeni yıl); takvime aktarma |
| **Yapay Zeka** | Saat ve zaman dilimi sorularını gerçek saat verisine dayanarak yanıtlar |
| **Hakkında ve Ekip** | Proje bilgisi, ekip künyesi, bilinen sınırlamalar, canlı veritabanı sayacı |

Ayrıca: Türkçe/İngilizce arayüz, açık/koyu tema, mobil uyum.

## Teknik yapı

```
Tarayıcı (GitHub Pages)  ──►  Cloudflare Worker  ──►  Workers AI (Gemma 4, yedek: GLM-4.7 Flash, Llama 3.1 8B)
   index.html, ek.js              │
   localStorage                   └──►  Cloudflare D1 (meetings, ai_log)

Dış API'ler: worldtimeapi.org, sunrise-sunset.org
```

- **Ön yüz:** HTML, CSS ve JavaScript (çerçevesiz), GitHub Pages'te yayında
- **Sunucu:** Cloudflare Worker; yapay zekâ isteklerini modele iletir, toplantı planlarını kaydeder ve getirir. Yalnızca izin verilen adreslerden gelen istekleri kabul eder, gizli anahtar sitede durmaz
- **Veritabanı:** Cloudflare D1
  - `meetings`: `id, title, date, tzs, slots, created_at`
  - `ai_log`: `q, model, created_at`
- **Yapay zekâ:** Cloudflare Workers AI. Model saati kendisi hesaplamaz; tarayıcı her soruya 18 ülkenin gerçek yerel saatlerini veri olarak ekler. Bir model cevap veremezse sıradaki yedek model denenir

### Uç noktalar (Worker)

| Yöntem | Yol | Açıklama |
|---|---|---|
| `POST` | `/` | Yapay zekâ cevabı (soru D1'e kaydedilir) |
| `POST` | `/api/meetings` | Toplantı planını kaydeder, `{id}` döner |
| `GET` | `/api/meetings?id=` | Kayıtlı planı getirir |
| `GET` | `/api/stats` | Veritabanındaki kayıt sayıları |

## Dosyalar

| Dosya | İçerik |
|---|---|
| `index.html` | Ana sayfa: saatler, kıyaslama, alarm, gün doğumu, geri sayım, yapay zekâ |
| `ek.js` | Ek modül: Toplantı Planlayıcı, kayıtlı toplantılar, Hakkında ve Ekip, takvim (.ics) aktarma |
| `arkaplan.jpg`, `arkaplan-acik.jpg` | Koyu ve açık tema arka planları |
| `sunum.pdf`, `sunum.pptx` | Proje sunumu |

## Yerelde çalıştırma

1. Depoyu indirin.
2. VS Code'da klasörü açıp **Live Server** ile `index.html`'i başlatın (ya da `python -m http.server`).
3. Yapay zekâ ve toplantı kaydı için Worker adresi gerekir. `index.html` içindeki `AI_URL` değişkeni kendi Worker adresinizi göstermelidir. Worker'daki `ALLOWED_ORIGINS` listesine site adresinizi ekleyin. Yerel `localhost` ve `127.0.0.1` adreslerine izin vardır.

## Bilinen sınırlamalar

- Alarmlar yalnızca tarayıcı sekmesi açıkken çalar. Çözüm olarak alarm ve geri sayımlar takvime aktarılabilir.
- Alarm, geri sayım ve kayıtlı toplantılar listesi tarayıcıda (localStorage) tutulur; cihazlar arasında taşınmaz.
- Mesai saatleri her ülke için 09:00–18:00 varsayılır; resmî tatiller dikkate alınmaz.
- worldtimeapi.org zaman zaman erişilemez; bu durumda yerel hesap kullanılır. Gün doğumu ve batımı yerel hesapla birkaç dakika sapabilir.
- Yapay zekâ cevapları hatalı olabilir. Workers AI'nın günlük ücretsiz payı sınırlıdır; yoğun kullanımda cevap gecikebilir ya da alınamayabilir.

## Bütçe

Tüm hizmetlerde ücretsiz katman kullanıldı: GitHub Pages, Cloudflare Workers, D1 ve Workers AI. Toplam maliyet: 0 ₺.

## Geliştirici

**Sedef Elmas** · Ön-Yüz Yazılım Geliştirme
Tasarım, kodlama, sunucu (Worker) ve veritabanı. Geliştirme sürecinde yapay zekâ (Claude) ile birlikte çalışıldı.

Gün doğumu ve batımı verisi için [sunrise-sunset.org](https://sunrise-sunset.org/) API'si kullanılmıştır.

---

# 🌍 Digital World Clock (English summary)

A web app that shows live clocks for 18 countries, compares two countries in plain sentences, finds shared meeting times for 2–5 countries (plans are saved to a database and shareable by link), offers alarms, countdowns, sunrise/sunset times, and an AI assistant that answers time-zone questions using real clock data.

- **Live site:** https://sedefelmass.github.io/dijital-dunya-saati/
- **Stack:** HTML/CSS/JavaScript on GitHub Pages, Cloudflare Worker, Cloudflare D1, Cloudflare Workers AI
- **Languages:** Turkish and English UI, light/dark theme, mobile friendly
