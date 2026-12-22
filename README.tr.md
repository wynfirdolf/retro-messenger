<div align="center">

<img src="build/icon.png" width="128" alt="Retro Messenger simgesi">

# Retro Messenger

**Claude Code ve ChatGPT ile, 2004'teymişiz gibi sohbet edin.**

Kişi listesi, görünen resimler, ifadeler, titreşim ve "… diyor ki:" iletileri.<br>
Her sohbet, bilgisayarınızda çalışan gerçek bir Claude Code ya da ChatGPT (Codex) oturumu.

[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-blue.svg)](LICENSE)
![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows-lightgrey)
![Diller](https://img.shields.io/badge/aray%C3%BCz-English%20%7C%20T%C3%BCrk%C3%A7e-orange)
![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)

[**⬇️ macOS veya Windows için indir**](../../releases/latest) · [Özellikler](#özellikler) · [Kurulum](#kurulum) · [Kaynaktan çalıştırma](#kaynaktan-çalıştırma) · [🇬🇧 English](README.md)

<br>

<img src="docs/tr/hero.png" alt="Retro Messenger: kişi listesi, sohbet penceresi ve bildirim kutusu" width="100%">

</div>

---

## Nedir?

Retro Messenger, [Claude Code](https://code.claude.com)'u 2000'lerin anlık mesajlaşma programlarını hatırlatan bir arayüzde kullanmanızı sağlayan bir masaüstü uygulamasıdır.

Bilgisayarınızda kurulu olan `claude` komutunu çalıştırır. Bu yüzden aboneliğiniz, ayarlarınız, eklentileriniz ve MCP sunucularınız olduğu gibi kullanılır. Claude dosyalarınızı okur, düzenler ve komut çalıştırır; siz de ona eski arkadaşlarınıza yazar gibi yazarsınız.

> 💡 Bu proje, Claude Code'u ilk kez Messenger tarzı bir sohbet penceresine taşıyan Mac uygulaması **[CMSN](https://cmsn.app)**'den ilham aldı. Ayrıntılar için [Teşekkürler](#teşekkürler) bölümüne bakın.

## Özellikler

<table>
<tr>
<td width="50%" valign="top">

### 👥 Kişi listesi
Her sohbet bir "kişi" ve her biri bir proje klasöründe çalışır. Simgenin rengi o sohbetin durumunu gösterir:

- 🟢 boşta
- 🟡 Claude çalışıyor ("Yazıyor…")
- 🟠 okunmamış yanıt var

Sohbetleri sabitleyebilir, yeniden adlandırabilir ve kendi gruplarınıza ayırabilirsiniz. Kişisel ileti ve durum seçimi (Çevrimiçi, Meşgul, Dışarıda) da var.

</td>
<td width="50%"><img src="docs/tr/list.png" alt="Kişi listesi"></td>
</tr>
<tr>
<td width="50%"><img src="docs/tr/emoticons.png" alt="İfade seçici"></td>
<td width="50%" valign="top">

### 💬 Sohbet penceresi
- "… diyor ki:" biçiminde iletiler ve canlı akan yanıtlar.
- Claude'un yaptığı işlemler (dosya okuma, düzenleme, komut çalıştırma) gri satırlarla görünür.
- Kod blokları renklendirilir ve bir **Kopyala** düğmesi vardır.
- İki tarafta büyük görünen resimler ve altta "… bir ileti yazıyor" durum çubuğu var.
- `:)` `(Y)` `<3` `(H)` gibi klasik kısayollar emojiye dönüşür. Ayrıca bir ifade ızgarası var.

</td>
</tr>
<tr>
<td width="50%" valign="top">

### 📳 Titreşim
Titreşim düğmesi pencereyi sallar, ses çalar ve Claude'a dikkatini çekmek istediğinizi iletir. Claude kısa bir cevapla ne durumda olduğunu söyler; uzun işlerde hızlıca durum sormanın en eğlenceli yolu. Claude o sırada bir işin ortasındaysa titreşim bekler ve o adım biter bitmez cevabını alır.

### 🔔 Bildirimler
Pencere arka plandayken yanıt gelirse:

- ses çalar,
- sağ altta bildirim kutusu açılır,
- Dock simgesi zıplar ve rozet sayısı görünür (Windows'ta görev çubuğu düğmesi yanıp söner ve kırmızı bir nokta çıkar).

Her kişi ne yaptığını gösterir: 🟡 çalışıyor, 🔴 izninizi bekliyor, 🟣 cevabınızı bekliyor (soru kartı açık ya da yanıt bir soruyla bitti), 🟠 okumadığınız yeni bir yanıt var.

**Döndüğünüzde:** Siz yokken biten bir yanıt için sohbette ve kişinin altında tek satırlık bir özet çıkar, ör. `✅ ContactForm.tsx düzeltildi · ⛔ login testi TEST_API_URL istiyor · 🙋 Varsayılan eklensin mi?`. Bu satırı küçük bir model (Claude Haiku) ayrı bir çağrıyla yazar, konuşmanın kendisi etkilenmez; **Ayarlar → İletiler**'dan kapatabilirsiniz.

Durumunuz "Meşgul" ise hepsi susar.

</td>
<td width="50%" align="center"><img src="docs/tr/toast.png" alt="Bildirim kutusu" width="300"><br><br><img src="docs/tr/signin.png" alt="Oturum açma ekranı" width="260"></td>
</tr>
<tr>
<td width="50%"><img src="docs/tr/import.png" alt="Önceki bir konuşmayı aç"></td>
<td width="50%" valign="top">

### 🕘 Terminaldeki konuşmalara devam
Terminalde `claude` ile bir şey mi başlattınız? Kişi listesinin altındaki **Önceki bir konuşmayı aç** bağlantısına tıklayın. Bilgisayarınızdaki tüm Claude Code konuşmaları başlığı, klasörü ve en son ne zaman kullanıldığıyla listelenir. Birini seçtiğinizde tüm geçmişiyle kişi listenize eklenir. Claude her şeyi hatırlar, siz de kaldığınız yerden yazmaya devam edersiniz.

</td>
</tr>
</table>

### 🤖 Claude ve ChatGPT
**Yeni sohbet başlat**'a tıklayıp dört seçenekten birini seçin:

- **Claude sohbeti:** Claude uygulamasındaki gibi sıradan bir sohbet, proje klasörü yok. Bilgisayarınızda giriş yapılmış Claude'u kullanır; Claude internette arama yapabilir ve gönderdiğiniz dosyaları okuyabilir.
- **ChatGPT sohbeti:** Aynısı ChatGPT için; bilgisayarınızda giriş yapılmış ChatGPT hesabını kullanır, internette arama yapabilir.
- **Claude Code**, kod yazmak için bir proje klasöründe.
- **ChatGPT (Codex)**, bir proje klasöründe.

<img src="docs/tr/newchat.png" alt="Yeni sohbet menüsü" width="300">

 ChatGPT sohbetleri, ChatGPT uygulamasıyla gelen Codex CLI'ı (ya da PATH'teki Codex'i) ve bilgisayarınızda zaten giriş yapılmış ChatGPT hesabını kullanır; Retro Messenger'da giriş yapmanız gerekmez. Modeli hesabınızdaki listeden (GPT-6.2-Sol, Astra…), düşünme eforunu ve ne kadar yetkisi olacağını (yalnızca okuma, proje klasörünü düzenleme ya da tam yetki) seçersiniz. ChatGPT sohbetleri kişi listesinde yeşil bir etiketle görünür.

<img src="docs/tr/chatgpt.png" alt="Bir ChatGPT sohbeti" width="70%">

### 💾 Sohbeti dışa aktarma
Bir sohbette **💾 Dışa aktar**'a tıklayın (ya da kişi listesinde sağ tıklayıp **Dışa aktar…**'ı seçin) ve **Markdown** ya da tek dosyalık bir **HTML** sayfası olarak kaydedin. Dosyada tüm konuşma saatleriyle, yazı rengin, ek adları ve kısa bir başlıkla yer alır; HTML açık ve koyu moda uyum sağlar.

### ⌨️ Slash komutları
İleti kutusuna **/** yazınca kullanabileceğiniz komutlar listelenir. Claude sohbetlerinde Claude Code'un terminaldeki komutlarının aynısı gelir — **/compact**, **/context**, **/usage**, **/code-review**, skill'leriniz ve eklenti komutları — her biri kısa açıklamasıyla. **↑ ↓** ile seçin, **Tab** ile doldurun, **Enter** ile çalıştırın. Bazıları her sohbette, ChatGPT'de de çalışır: **/clear** (yeni oturum), **/export** ve **/nudge**. Yanıtlardaki tablolar (ör. **/context** çıktısı) gerçek tablo olarak gösterilir.

<img src="docs/tr/slash.png" alt="Slash komut menüsü" width="70%">

### ⏰ İletiyi sonra gönderme
İletinizi yazın, **⏰ Sonra**'ya tıklayın ve ne zaman gideceğini seçin:

- **Kullanım limiti sıfırlanınca**; böylece Claude işe kendiliğinden devam eder (yalnızca Claude sohbetleri),
- 1 saat sonra, yarın sabah ya da seçtiğiniz bir saatte.

Bekleyen iletiler yazı kutusunun üstünde listelenir; oradan hemen gönderebilir ya da iptal edebilirsiniz. O anda Claude hâlâ çalışıyorsa ileti, yanıt biter bitmez gider. Retro Messenger'ın çalışıyor ve bilgisayarın uyanık olması gerekir. Bir saatten fazla ("limit sıfırlanınca" için 12 saatten fazla) gecikmiş bir ileti habersizce gönderilmez: kaçırıldı diye işaretlenir ve sizi bekler.

<img src="docs/tr/later.png" alt="İletiyi sonra gönderme" width="70%">

### 🖥️ Menü çubuğu simgesi
Mac'te menü çubuğunda, Windows'ta saatin yanında duran simge pencere açmadan durumu gösterir: 🔴 izninizi bekliyor, 🟣 cevabınızı bekliyor, 🟡 çalışıyor, 🟠 yeni yanıt var, 🟢 boşta. Mac'te yanında sayı da görünür; 5 saatlik limitin %80'i dolunca yüzdesi eklenir.

Tıklayınca limitleriniz, hangi sohbetin ne yaptığı ve zamanlanmış iletiler açılır; bir sohbete tıklayıp ona geçebilirsiniz. Sağ tıklayınca durumunuzu değiştirebilir, Ayarlar'ı açabilir ya da çıkabilirsiniz.

**Windows'ta** pencereleri kapatmak artık uygulamadan çıkarmaz: uygulama saatin yanında kalır, zamanlanmış iletiler ve bildirimler kaçmaz. Çıkmak için simgeye sağ tıklayın. İkisini de **Ayarlar → Görünüm**'den değiştirebilirsiniz.

<img src="docs/tr/tray.png" alt="Menü çubuğu simgesi ve açılan penceresi" width="60%">

### 🔎 Arama ve gruplar
- **Arama:** Kişi listesinin üstündeki kutu bütün sohbetlerin iletilerinin içinde de arar. Bir sonuca tıklayınca sohbet o iletide açılır ve aranan sözcükler işaretlenir. Her sohbetin son 500 iletisi aranabilir.
- **Gruplar:** Bir sohbete sağ tıklayıp **Gruba taşı → Yeni grup…**'u seçin ya da sohbeti bir grubun üstüne sürükleyin. Grubu yeniden adlandırmak, taşımak veya silmek için adına sağ tıklayın; grup silinince içindeki sohbetler kalır.

<img src="docs/tr/search.png" alt="İletilerde arama" width="300">

### 📎 Dosya ve resim gönderme
**📎 Dosya gönder** düğmesine tıklayın, dosyaları sohbete sürükleyin ya da ⌘V / Ctrl+V ile yapıştırın (ekran görüntüleri dahil). Dosyalar, siz Gönder'e basana kadar mesaj kutusunun üstündeki tepside bekler. Claude resimleri açmasına gerek kalmadan hemen görür. Diğer dosya ve klasörlerin yolunu alır ve onları kendisi açar; proje klasörünün dışındaysa önce bir izin kartı çıkar. Geçmişte resimler küçük resim, dosyalar kart olarak görünür; tıklayınca açılırlar.

<img src="docs/tr/files.png" alt="Dosya ve resim gönderme" width="70%">

### 🔐 İzin onayı
Claude bir komut çalıştırmak, bir dosyayı düzenlemek ya da bir plana başlamak istediğinde sohbette sarı bir kart açılır. Kartta tam olarak ne yapmak istediği görünür: komut, değişiklik ya da plan. **İzin ver**, **Bu oturumda hep izin ver** veya **Reddet**'i seçersiniz. Pencere arka plandaysa ses çalar, bildirim kutusu açılır, Dock simgesi zıplar (Windows'ta görev çubuğu düğmesi yanıp söner) ve kişi listesinde o sohbet kırmızıya döner. Her sohbet için Claude'un ne kadarını kendi başına yapabileceğini seçebilirsiniz:

| Yetki | Claude şundan önce sorar… |
| --- | --- |
| Her değişiklikte sor | her düzenleme ve komut |
| Düzenlemelere izin ver, komutları sor *(varsayılan)* | komut çalıştırmak |
| Plan modu | çalışmaya başlamak; önce plan yapar, siz onaylarsınız |
| Tam yetki | hiçbir şey |

<img src="docs/tr/permission.png" alt="İzin kartı" width="70%">

### 🙋 Soru kartları
Claude'un sizin karar vermenize ihtiyacı olduğunda seçenekler sohbette bir kart olarak çıkar. Bir seçeneğe tıklayın, soru izin veriyorsa birkaçını seçin ya da kendi cevabınızı yazın. İsterseniz geçebilirsiniz; Claude cevapsız devam eder. Siz cevaplayana kadar kişi, listede mor görünür. (Yalnızca Claude sohbetlerinde.)

<img src="docs/tr/question.png" alt="Soru kartı" width="70%">

### ⭐ Kopyala, alıntıla, yeniden gönder, yıldızla
Bir iletiye sağ tıklayıp kopyalayabilir, sonraki iletinizde alıntılayabilir, kendi iletinizi yeniden gönderebilir ya da yıldızlayabilirsiniz. Sohbetin üstündeki **⭐ Yıldızlılar** düğmesi yıldızlı iletileri listeler ve tıklayınca o iletiye götürür. Uzun sohbetlerde eski iletiler silinirken yıldızlılar korunur.

### 🖼️ Sohbet arka planı
Sohbetin altındaki **🖼️** düğmesine tıklayıp bir arka plan seçin: tepeler, gün batımı, gece, benekli, pötikare, defter, kalpler ya da kendi resminiz. Her sohbetin arka planı ayrı olabilir, isterseniz birini bütün sohbetlerde kullanın. Yazılar okunaklı kalsın diye arka planlar açık ve karanlık modda yumuşatılır.

<img src="docs/tr/background.png" alt="Sohbet arka planı seçme" width="70%">

### 🪟 Pencere rengi
Eski masaüstü temalarındaki gibi mavi, gümüş ya da zeytin yeşili. **Ayarlar → Görünüm**'den seçin; her birinin karanlık hâli de var.

<img src="docs/tr/skins.png" alt="Mavi, gümüş ve zeytin yeşili pencereler" width="100%">

### 🎨 Kendi yazı tipin ve rengin
Tıpkı eskisi gibi: sohbetin altındaki **A Yazı tipi** düğmesine tıklayın; bir yazı tipi, **K** / *İ* / altı çizili / üstü çizili ve bir renk seçin. İletileriniz, hatta yazdığınız kutu bile o stilde görünür. Tahoma ve Georgia gibi klasiklerden ya da Comic Neue'dan Press Start 2P'ye 14 Google Fonts yazı tipinden seçebilirsiniz; ya da **Ayarlar → Yazı Tipleri**'nden kendi **.ttf / .otf / .woff / .woff2** dosyanızı yükleyin, aynı panelde görünsün. Yazı tipleri uygulamayla birlikte gelir, internet olmadan da çalışır. Koyu temada koyu renkler okunabilsin diye otomatik olarak açılır.

<img src="docs/tr/fonts.png" alt="Yazı tipi ve renk seçici" width="70%">

### 🌙 Karanlık mod
Gece kod yazanlar için. Kişi listesinin altındaki 🌓 menüsünden **Otomatik** (sistemi takip eder), **Açık** veya **Koyu** seçebilirsiniz.

<img src="docs/tr/dark.png" alt="Karanlık modda Retro Messenger" width="100%">

### 🔊 Kendi seslerin
Her ses (uygulama açılırken, kapanırken, oturum açma, oturum kapatma, yeni ileti, titreşim) değiştirilebilir: olayın adını taşıyan bir `mp3`, `wav` ya da `ogg` dosyasını (`nudge.mp3`, `login.wav`, …) `sounds` klasörüne at. **Ayarlar → Sesler**'de tüm sesleri ya da sadece açılış ve kapanış seslerini kapatan anahtarlar vardır; ayrıca hangilerinin özel olduğunu gösterir ve klasörü açar. Eksik ya da bozuk dosya yerleşik sese döner. Klasörde bir `README.txt` bulunur; rehber [docs/SOUNDS.md](docs/SOUNDS.md) dosyasında: dosya adları, her ses için en uzun süre (0,5 ile 5 sn), biçimler (MP3 128 kbps CBR / 44,1 kHz, WAV 16 bit 44,1 kHz) ve boyut (2 MB).

### ⚙️ Diğerleri
- Her sohbet için **model, sürüm ve efor** seçimi. Önce aileyi (Fable, Opus, Sonnet, Haiku), sonra sürümü (örneğin Opus 5.5, 5 veya 4.8) ya da "En yeni"yi seçin. Efor Düşük'ten Maksimum'a kadar ayarlanabilir; modelin desteklemediği seviyeler listede görünmez.
- Claude'un 5 saatlik kullanım sınırını gösteren **kullanım çubuğu** ve **%80'i dolunca uyarı** (her dönemde bir kez; **Ayarlar → İletiler**'den kapatılabilir).
- **Açık ve koyu tema**, varsayılan olarak otomatik.
- **Türkçe ve İngilizce** arayüz. Sistem dilinize göre açılır; kişi listesinin altından değiştirebilirsiniz.
- Uygulama kapanıp açılınca sohbetler ve Claude oturumları kaldığı yerden devam eder.
- Seslerin hepsi uygulama içinde üretilir; harici ses dosyası yoktur.

## Kurulum

### Hazır sürüm (macOS, Apple Silicon)

1. [Releases](../../releases/latest) sayfasından `.dmg` dosyasını indirin.
2. Açın ve **Retro Messenger**'ı **Applications** klasörüne sürükleyin.
3. Uygulama Apple tarafından imzalanmadığı için ilk açılışta macOS uyarı verir. **Sistem Ayarları → Gizlilik ve Güvenlik** bölümüne gidip **Yine de Aç**'a tıklayın. Bunun yerine terminalde şu komutu da çalıştırabilirsiniz:
   ```bash
   xattr -dr com.apple.quarantine "/Applications/Retro Messenger.app"
   ```

### Hazır sürüm (Windows, 64 bit)

1. [Releases](../../releases/latest) sayfasından `Retro-Messenger-Setup-X.Y.Z-x64.exe` dosyasını indirin.
2. Çalıştırın. Yalnızca sizin kullanıcınız için kurulur (yönetici izni gerekmez) ve uygulamayı açar.
3. Kurulum dosyası imzalı olmadığı için Windows SmartScreen "Windows kişisel bilgisayarınızı korudu" diyebilir. **Ek bilgi → Yine de çalıştır**'a tıklayın.
4. **Güncellemeler otomatiktir.** Uygulama GitHub'da yeni sürüm olup olmadığına bakar ve arka planda indirir. Windows'ta saatin yanındaki simgeden çıktığınızda kurulur (ya da **Ayarlar → Hakkında → Yeniden başlat ve kur** ile hemen); macOS'ta, uygulama Apple Developer kimliğiyle imzalı olmadığı için **Yeniden başlat ve kur**'a tıklayınca yeni sürüm yerine kopyalanır ve yeniden açılır. Denetlemeyi aynı yerden kapatabilirsiniz.

**Gereksinim:** aşağıdakilerden en az biri kurulu ve giriş yapılmış olmalı:
- [Claude Code](https://code.claude.com): terminalde bir kez `claude` çalıştırın.
- [ChatGPT uygulaması](https://chatgpt.com/download) (Codex içinde gelir) ya da [Codex CLI](https://github.com/openai/codex): bir kez giriş yapın.

### Kaynaktan çalıştırma

```bash
git clone https://github.com/wynfirdolf/retro-messenger.git
cd retro-messenger
npm install
npm start
```

npm 11 kurulum betiklerini varsayılan olarak çalıştırmayabilir. `npm start` "Electron failed to install correctly" derse bir kez `node node_modules/electron/install.js` çalıştırın.

### Paketleme

| Komut | Ne yapar |
| --- | --- |
| `npm run install:mac` | Uygulamayı derler, yerel imzayla imzalar ve `/Applications` klasörüne kurar |
| `npm run dist:mac` | `dist/` içine `.dmg` üretir |
| `npm run dist:win` | `dist/` içine Windows kurulum dosyası (`.exe`) üretir; Windows'ta çalıştırın |

## Nasıl çalışır?

```
┌──────────────┐   IPC   ┌───────────────┐   stdin/stdout (stream-json)   ┌──────────────┐
│  Arayüz      │ ◄─────► │  Electron     │ ◄────────────────────────────► │  claude -p   │
│  (renderer/) │         │  ana süreç    │                                │  (her sohbet │
└──────────────┘         └───────────────┘                                │   için bir)  │
                                                                          └──────────────┘
```

Her sohbet için arka planda `claude -p --input-format stream-json --output-format stream-json` süreci çalışır. Yanıtlar parça parça akar. Oturum kimliği saklandığı için uygulama yeniden açıldığında `--resume` ile kaldığı yerden devam edilir.

| Dosya | Görev |
| --- | --- |
| `main.js` | Pencereler, IPC, bildirimler, Dock rozeti / görev çubuğu noktası, titreşim |
| `src/codex-session.js` | ChatGPT sohbetleri için `codex exec --json` çalıştırır ve olaylarını aynı biçime çevirir |
| `src/claude-session.js` | `claude` sürecini yönetir ve akan olayları sadeleştirir |
| `src/store.js` | Profil ve sohbet geçmişi (kullanıcı veri klasöründe `data.json`) |
| `src/export.js` | Bir konuşmayı Markdown ya da HTML'e çevirir |
| `src/tray.js` | Menü çubuğu simgesi ve penceresinin yeri |
| `src/wallpapers.js` | Sohbet arka planları ve kendi resimleriniz |
| `src/search.js` | Bütün sohbetlerin iletilerinde arar |
| `renderer/highlight.js` | Kod bloklarını renklendirir |
| `src/history.js` | Claude Code'un kaydettiği konuşmaları (`~/.claude/projects`) içe aktarmak için okur |
| `renderer/i18n.js` | Türkçe ve İngilizce metinler |
| `renderer/fonts/` | Google Fonts'tan alınan ileti yazı tipleri ve lisansları (`npm run fonts` ile yeniden indirilir) |
| `renderer/models.js` | Model aileleri, sürümler ve her birinin desteklediği efor seviyeleri |
| `renderer/` | Arayüz: `list` kişi listesi, `chat` sohbet penceresi, `toast` bildirim kutusu, `common` ortak stil ve yardımcılar |

### Yeni dil ekleme
`renderer/i18n.js` içindeki `en` bloğunu kopyalayın, yeni bir dil koduyla adlandırın ve metinleri çevirin. Yeni dil, dil menüsünde kendiliğinden görünür.

## Bilinen sınırlar

- ChatGPT (Codex) sohbetleri izin sormak yerine bir korumalı alanda çalışır; yanıtlar akarak değil, bütün olarak gelir.
- Google Antigravity desteklenmiyor: Antigravity uygulamasının dışında çalışan bir komut satırı aracı yok.
- macOS'taki güncelleme kurulumu Apple tarafından imzalı değildir (Apple Developer kimliği yok); bu yüzden düz bir dosya kopyalamadır, Apple'ın imza denetiminden geçmez. Yine de tek tıkla **Ayarlar → Hakkında → Yeniden başlat ve kur**.
- Hazır sürümler Apple Silicon Mac'ler ve 64 bit Windows içindir. Intel Mac'lerde kaynaktan çalıştırılabilir.

### 👍 claude.ai ve chatgpt.com ile eşitleme için destek ver
Retro Messenger'daki sohbetler Claude ve ChatGPT uygulamalarında ya da sitelerinde görünmüyor; oradaki mevcut sohbetlerin de burada açılamıyor. Bunun sebebi, resmi komut satırı araçlarında bunu yapmanın henüz bir yolu olmaması. Bunun için istek açtık:

- **Claude:** [anthropics/claude-code#13843](https://github.com/anthropics/claude-code/issues/13843)
- **ChatGPT:** [openai/codex#62754](https://github.com/openai/codex/issues/62754)

Sen de istiyorsan bağlantılara girip 👍 ver. Ne kadar çok kişi isterse yapılma ihtimali o kadar artar.

## Yol haritası

- [x] ~~*Windows sürümü*~~
- [x] ~~*Uygulama içinden izin onayı*~~
- [ ] Görünen resim olarak kendi fotoğrafını yükleme
- [x] ~~*Yazı tipi ve renk seçimi*~~
- [x] ~~*Sohbet geçmişini dışa aktarma*~~
- [x] ~~*Otomatik güncelleme*~~

Katkılar memnuniyetle karşılanır. Bir issue açabilir veya pull request gönderebilirsiniz.

## Teşekkürler

Fikir, Claude Code'u 2000'lerin başındaki Messenger tarzı bir pencerede çalıştıran Mac uygulaması **[CMSN](https://cmsn.app)**'den geliyor. Bu fikrin özenle yapılmış, yerel bir sürümünü istiyorsanız CMSN'e göz atın ve yapımcısını destekleyin. 💙

Retro Messenger sıfırdan yazılmış ayrı ve açık kaynaklı bir projedir. CMSN ile ortak kodu, görseli veya sesi yoktur.

## Yazı tipleri

İleti yazı tipleri [Google Fonts](https://fonts.google.com)'tan alınmıştır ve kendi lisanslarıyla birlikte dağıtılır (SIL Open Font License 1.1; Permanent Marker için Apache 2.0). Lisans metinleri `renderer/fonts/licenses/` klasöründedir.

## Yasal not

Retro Messenger bağımsız bir hayran projesidir. Microsoft veya Anthropic ile bir bağlantısı yoktur ve onlar tarafından onaylanmamıştır. "MSN" ve "Windows Live Messenger" Microsoft'un, "Claude" Anthropic'in ticari markalarıdır. Uygulamadaki logo, simgeler ve sesler bu proje için sıfırdan yapıldı. Görünen resimler ve ifadeler sistemin emoji yazı tipini kullanır.

## Lisans

[MIT](LICENSE) © 2026 Wynfirdolf
