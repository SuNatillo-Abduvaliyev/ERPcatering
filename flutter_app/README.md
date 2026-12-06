# 📱 Osiyo Catering AI — Flutter Mobil va Desktop Ilovasi (100% Paritet)

Ushbu Flutter loyihasi **Osiyo Catering** korxonasi uchun to‘liq kross-platforma (Android, iOS, Planshet, Desktop va Web) boshqaruv tizimidir. Ilova web-dashboard bilan **100% bir xil interfeys (UI), dizayn tizimi, ranglar palitrasi va to‘liq funksional imkoniyatlar**ga ega.

Ilova to‘g‘ridan-to‘g‘ri **Firebase Cloud Firestore** (`foodmanager-137a6`) va **Google Gemini AI** dvigateli bilan real-vaqtda sinxronlashgan.

---

## 🎨 Vizual va Funksional Paritet (Web Dashboard bilan 1:1)

1. **Moslashuvchan Dizayn (Adaptive Responsive Layout):**
   - **Keng ekranda (Desktop / Planshet):** Web-dashboard kabi chap tomonda 260px kenglikdagi quyuq Slate (`#0F172A`) yon menyu (Sidebar), tizim holati (Firebase, Gemini 2.5, Telegram Bot), foydalanuvchi roli va 8 ta modul.
   - **Mobil telefonda:** Qulay va tezkor Drawer hamda pastki BottomNavigationBar.
   - **Yuqori navigatsiya paneli (Header):** Jonli ogohlantirishlar, tekshiruvdagi buyurtmalar soni, ombor defitsitlari, foydalanuvchi profili va **Rol tanlash (Admin, Menejer, Bosh Oshpaz)**.

2. **8 ta To‘liq Modul:**
   - **1. Boshqaruv paneli (`dashboard_screen.dart`):** Bugungi reja porsiyalar, kutilayotgan tushum, tekshiruvdagi buyurtmalar, ombor defitsit kartochkalari, Gemini AI tavsiya banneri, jonli buyurtmalar oqimi va tezkor amallar tugmalari.
   - **2. Menyu & Retseptlar (`menu_screen.dart`):** Taomlar katalogi, sotish narxi va haqiqiy tannarx (Food Cost %), marja va rentabellik tahlili, texnologik kartalar (Brutto, Chiqindi %, Netto), hamda **Dinamik Porsiya & Xomashyo Kalkulyatori (50, 100, 200, 500 porsiya uchun kerakli go‘sht, guruch, sabzi miqdorlari)**.
   - **3. Ombor & Xomashyo (`inventory_screen.dart`):** Barcha xomashyo pozitsiyalari, minimal limit signallari, kategoriyalar bo‘yicha filtrlar, tovar **Kirim qilish (Receipt)** va **Oshxona sarfi chiqimi (Usage)** dialoglari (o‘rtacha tannarxni avtomatik yangilash bilan).
   - **4. Buyurtmalar & Mijozlar (`orders_screen.dart`):** Status tablari (Barchasi, Tasdiqlash kerak, Oshxonada, Tayyor, Yetkazildi, Bekor qilingan), **Yangi Buyurtma qabul qilish modal dialogi (`new_order_dialog.dart`)**, mijoz telefoni va yetkazish vaqti, to‘lov holati (To‘langan / Qisman / Nasiya qarz), rollar bo‘yicha tasdiqlash tugmalari.
   - **5. AI Prognoz & Xaridlar (`ai_forecast_screen.dart`):** Gemini 2.5 Flash talab tahlili (hafta kuni omili, marosimlar, ob-havo), taomlar bo‘yicha oshpaz buferi va tuzatishi, Bosh Oshpaz tasdiqlashi, hamda **Avtomatik Xaridlar Rejasi (Purchase Plan)** va xarid byudjetini Menejer tomonidan tasdiqlash.
   - **6. Kassa & Moliya (`finance_screen.dart`):** Sof kassa balansi, tushumlar, to‘lov turlari tahlili, **Mijozlar Qarzdorlik Daftari (Nasiyalar)**, to‘lovni qabul qilib qarzni yopish dialogi (`settleDebt`), tranzaksiyalar jurnali, hamda oshpaz roli uchun moliyaviy ma’lumotlarni yashirish (RBAC).
   - **7. Telegram & Instagram AI (`integrations_screen.dart`):** `@OsiyoDeliveryBot` jonli ulanish va token holati, Instagram AI holati, hamda **Gemini AI Tabiiy Til Sinovi (Telegram Test Simulyatori)** — mijoz erkin matnda yozgan xabarni tahlil qilib avtomatik buyurtmaga aylantirish.
   - **8. Audit jurnali (`audit_screen.dart`):** O‘zgarmas (immutable) xavfsizlik jurnali, har bir amal, bajaruvchi ismi, roli, eski va yangi qiymat o‘zgarishlari, modullar bo‘yicha filtrlar.

---

## 🏗️ Loyiha Fayllari Tuzilishi

```text
flutter_app/
├── pubspec.yaml                 # Qaramliklar (firebase_core, cloud_firestore, provider, intl, google_fonts)
├── README.md
└── lib/
    ├── main.dart                # Ilova kirish nuqtasi va Plus Jakarta Sans mavzusi
    ├── config/
    │   └── firebase_options.dart # Firebase (foodmanager-137a6) sozlamalari
    ├── models/
    │   ├── order.dart           # Buyurtmalar va mijoz ma'lumotlari
    │   ├── inventory_item.dart  # Ombor xomashyolari
    │   ├── dish.dart            # Taomlar va texnologik kartalar (Recipe & RecipeIngredient)
    │   ├── forecast.dart        # AI prognozi va Xaridlar rejasi (PurchasePlan)
    │   ├── finance.dart         # Kassa tranzaksiyalari (CashTransaction)
    │   └── audit_log.dart       # O‘zgarmas tizim auditi
    ├── services/
    │   └── firebase_service.dart# Firestore real-vaqtli oqimlar va batch tranzaksiyalar
    ├── providers/
    │   └── catering_provider.dart # To‘liq reaktiv holat va barcha biznes amallar
    ├── screens/
    │   ├── main_shell.dart      # Moslashuvchan Slate sidebar va bosh qobiq
    │   ├── dashboard_screen.dart# Boshqaruv paneli
    │   ├── menu_screen.dart     # Menyu va texnologik kartalar
    │   ├── inventory_screen.dart# Ombor va xomashyo
    │   ├── orders_screen.dart   # Buyurtmalar portfeli
    │   ├── ai_forecast_screen.dart # AI talab prognozi va xaridlar
    │   ├── finance_screen.dart  # Kassa, moliya va qarzdorlik
    │   ├── integrations_screen.dart # Telegram va Instagram AI tester
    │   └── audit_screen.dart    # Xavfsizlik auditi jurnali
    └── widgets/
        ├── new_order_dialog.dart # Yangi buyurtma yaratish modali
        ├── stock_transaction_dialog.dart # Omborga kirim va chiqim qilish modali
        ├── metric_card.dart     # Ko‘rsatkich kartochkalari
        └── order_status_badge.dart
```

---

## 🚀 Ishga Tushirish Buyruqlari

```bash
# 1. Paketlarni yuklab olish
cd flutter_app
flutter pub get

# 2. Ishga tushirish (Debug)
flutter run

# 3. Android APK yig‘ish (Release)
flutter build apk --release

# 4. Web yoki Desktop sifatida ishga tushirish
flutter run -d chrome
```
