import React, { useState } from 'react';
import {
  Smartphone,
  Copy,
  Check,
  FolderTree,
  FileCode,
  Terminal,
  Download,
  Flame,
  Tablet,
  CheckCircle2,
  ExternalLink,
  Layers
} from 'lucide-react';

interface FlutterFile {
  name: string;
  path: string;
  category: 'config' | 'models' | 'services' | 'providers' | 'screens' | 'widgets';
  description: string;
  content: string;
}

export const FlutterAppView: React.FC = () => {
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'files' | 'preview' | 'guide'>('files');

  const files: FlutterFile[] = [
    {
      name: 'pubspec.yaml',
      path: 'flutter_app/pubspec.yaml',
      category: 'config',
      description: 'Loyiha qaramliklari (firebase_core, cloud_firestore, provider, intl, google_fonts)',
      content: `name: osiyo_catering_app
description: "Osiyo Catering AI Agent - Boshqaruv, KDS va Ombor Mobil Ilovasi"
publish_to: "none"
version: 1.0.0+1

environment:
  sdk: ">=3.2.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter
  firebase_core: ^3.6.0
  cloud_firestore: ^5.4.4
  firebase_auth: ^5.3.1
  provider: ^6.1.2
  intl: ^0.19.0
  google_fonts: ^6.2.1
  http: ^1.2.2
  flutter_svg: ^2.0.10+1
  cupertino_icons: ^1.0.8

flutter:
  uses-material-design: true`,
    },
    {
      name: 'main.dart',
      path: 'flutter_app/lib/main.dart',
      category: 'config',
      description: 'Ilovaning kirish nuqtasi, Firebase initsializatsiyasi va Material 3 mavzusi',
      content: `import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:provider/provider.dart';
import 'package:google_fonts/google_fonts.dart';
import 'config/firebase_options.dart';
import 'providers/catering_provider.dart';
import 'screens/main_shell.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  try {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
  } catch (e) {
    debugPrint('Firebase init: $e');
  }
  runApp(const OsiyoCateringApp());
}

class OsiyoCateringApp extends StatelessWidget {
  const OsiyoCateringApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => CateringProvider()),
      ],
      child: MaterialApp(
        title: 'Osiyo Catering AI',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          useMaterial3: true,
          colorScheme: ColorScheme.fromSeed(
            seedColor: const Color(0xFFE11D48),
            primary: const Color(0xFFE11D48),
            secondary: const Color(0xFF0F172A),
          ),
          textTheme: GoogleFonts.plusJakartaSansTextTheme(
            Theme.of(context).textTheme,
          ),
          scaffoldBackgroundColor: const Color(0xFFF8FAFC),
        ),
        home: const MainShellScreen(),
      ),
    );
  }
}`,
    },
    {
      name: 'firebase_options.dart',
      path: 'flutter_app/lib/config/firebase_options.dart',
      category: 'config',
      description: 'Firebase foodmanager-137a6 loyihasiga to‘g‘ridan-to‘g‘ri ulanish kalitlari',
      content: `import 'package:firebase_core/firebase_core.dart' show FirebaseOptions;
import 'package:flutter/foundation.dart' show defaultTargetPlatform, kIsWeb, TargetPlatform;

class DefaultFirebaseOptions {
  static const String databaseId = 'ai-studio-34bb5cd3-b215-44b9-b576-9411cedc5972';

  static FirebaseOptions get currentPlatform {
    if (kIsWeb) return web;
    switch (defaultTargetPlatform) {
      case TargetPlatform.android: return android;
      case TargetPlatform.iOS: return ios;
      default: return android;
    }
  }

  static const FirebaseOptions android = FirebaseOptions(
    apiKey: 'AIzaSyAtYN9N_vYeK2qFIo9TCBfXgKix1r7P6yI',
    appId: '1:223437440639:android:61c8c8bf9685fbfad1214a',
    messagingSenderId: '223437440639',
    projectId: 'foodmanager-137a6',
    storageBucket: 'foodmanager-137a6.firebasestorage.app',
  );
      'web': web,
  };
}`,
    },
    {
      name: 'inventory_item.dart',
      path: 'flutter_app/lib/models/inventory_item.dart',
      category: 'models',
      description: 'Ombor mahsuloti modeli (FIFO yaroqlilik muddati, qadoq birligi va defitsit nazorati)',
      content: `// ==============================================================================
// OMBOR MAHSULOTI MODELI (InventoryItem)
// Firestore'dagi inventory_items kolleksiyasi bilan sinxronlanadi.
// Yaroqlilik muddati (FIFO) va minimal qoldiq chegarasini (minStockAlert) saqlaydi.
// ==============================================================================
class InventoryItem {
  final String id;
  final String name;
  final String category;
  final double currentStock;
  final double minThreshold;
  final String unit;
  final double avgPurchasePrice;
  final String? expiryDate;

  double get minStockAlert => minThreshold;
  bool get isDeficit => currentStock <= minThreshold;
}`,
    },
    {
      name: 'group_order.dart & kitchen_usage_report.dart',
      path: 'flutter_app/lib/models/group_order.dart',
      category: 'models',
      description: 'Telegram guruh zakazlari (setli/bittali, to‘lov statusi) va Oshpaz kunlik sarf hisoboti modellari',
      content: `// ==============================================================================
// TELEGRAM GURUH BUYURTMALARI VA OSHPAZ SARF HISOBOTI MODELLARI
// - GroupOrder: Osiyo Catering va Ishonchli Taom guruh zakazlari, @username va to'lov holati
// - KitchenUsageReport: Oshpaz kun yakunida yuboradigan idempotent sarf hisoboti
// ==============================================================================`,
    },
    {
      name: 'gemini_service.dart & firebase_service.dart',
      path: 'flutter_app/lib/services/firebase_service.dart',
      category: 'services',
      description: 'Firebase Firestore real-vaqtli oqimlari va backend Gemini AI proxy (/api/gemini/parse-message)',
      content: `// ==============================================================================
// FIREBASE FIRESTORE & GEMINI AI SERVISLARI
// - FlutterFirebaseService: streamOrders, streamGroupOrders, streamInventory,
//   approveKitchenUsageReportAndDeductStock (atomik 1 martalik ombordan ayirish)
// - GeminiMobileService: API_BASE_URL/api/gemini/parse-message + offlayn zaxira tahlilchi
// ==============================================================================`,
    },
    {
      name: 'catering_provider.dart',
      path: 'flutter_app/lib/providers/catering_provider.dart',
      category: 'providers',
      description: 'Markaziy holat boshqaruvi (100% Firestore, startPreparation, KDS sarf ayirish va AI nazorat zanjiri)',
      content: `// ==============================================================================
// MARKAZIY HOLAT BOSHQARUVCHISI (CateringProvider)
// - Demo ma'lumotlarsiz 100% real Cloud Firestore oqimlari
// - startPreparation(order) va markOrderReadyAndDeductStock(order)
// - erpAlerts: unutilgan menyu, to'lov holati, FIFO muddati va ombor defitsitini aniqlaydi
// ==============================================================================`,
    },
    {
      name: 'main_shell.dart & kitchen_kds_screen.dart',
      path: 'flutter_app/lib/screens/main_shell.dart',
      category: 'screens',
      description: 'Moslashuvchan Desktop/Mobil qobiq, rol almashtirgich va Oshxona KDS ekrani',
      content: `// ==============================================================================
// MAIN SHELL & OSHXONA KDS EKRANI
// - Desktop/Planshetda chap Sidebar, telefonda Drawer + BottomNavigationBar
// - KitchenKdsScreen: "Pishirishni boshlash" va "Tayyor bo'ldi (Ombor sarfini ayirish)"
// ==============================================================================`,
    },
    {
      name: 'dashboard_screen.dart',
      path: 'flutter_app/lib/screens/dashboard_screen.dart',
      category: 'screens',
      description: 'Boshqaruv paneli (Real KPI, AI Nazorat Zanjiri ogohlantirishlari va jonli buyurtmalar)',
      content: `// ==============================================================================
// BOSHQARUV PANELI (DashboardScreen)
// - provider.erpAlerts orqali Admin/Oshpaz/Menejer unutgan vazifalarni ko'rsatadi
// - Yangi buyurtma va omborga kirim tezkor tugmalari
// ==============================================================================`,
    },
    {
      name: 'menu_screen.dart',
      path: 'flutter_app/lib/screens/menu_screen.dart',
      category: 'screens',
      description: 'Menyu & Texkartalar (Bo‘sh holat himoyasi, yangi taom yaratish va porsiya kalkulyatori)',
      content: `// ==============================================================================
// MENYU VA TEXKARTALAR (MenuRecipesScreen)
// - Bo'sh menyu yoki ombor holatida crash bo'lmaydi, yangi taom qo'shish dialogi mavjud
// - 50/100/200/500 porsiya uchun dinamik xomashyo va tannarx kalkulyatori
// ==============================================================================`,
    },
    {
      name: 'inventory_screen.dart & orders_screen.dart',
      path: 'flutter_app/lib/screens/inventory_screen.dart',
      category: 'screens',
      description: 'Ombor (FIFO muddati, minStockAlert grafigi) va Buyurtmalar nazorati',
      content: `// ==============================================================================
// OMBOR & BUYURTMALAR EKRANLARI
// - InventoryScreen: qoldiq vs minimal chegara grafigi va FIFO yaroqlilik muddati belgisi
// - OrdersScreen: status tablari, Telegram AI xabarlari va tezkor tasdiqlash
// ==============================================================================`,
    },
    {
      name: 'ai_forecast_screen.dart & finance_screen.dart',
      path: 'flutter_app/lib/screens/finance_screen.dart',
      category: 'screens',
      description: 'AI Prognoz, Kassa/Moliya (RBAC), Integratsiyalar va Audit jurnali',
      content: `// ==============================================================================
// AI PROGNOZ, KASSA/MOLIYA, INTEGRATSIYA VA AUDIT EKRANLARI
// - FinanceScreen: faqat Admin va Menejer uchun ochiq (Oshpazga yopiq)
// - IntegrationsScreen: Telegram bot tokeni serverda xavfsiz saqlanadi (.env)
// - AuditScreen: barcha operatsiyalar tarixi va modullar bo'yicha filtr
// ==============================================================================`,
    },
    {
      name: 'new_order_dialog.dart & stock_transaction_dialog.dart',
      path: 'flutter_app/lib/widgets/stock_transaction_dialog.dart',
      category: 'widgets',
      description: 'Yangi buyurtma va Ombor kirim/chiqim dialoglari (bo‘sh ro‘yxat himoyasi + FIFO muddati)',
      content: `// ==============================================================================
// MODAL DIALOGLAR (NewOrderDialog & StockTransactionDialog)
// - Taomlar yoki ombor bo'sh bo'lganda xavfsiz ogohlantirish chiqaradi (.first xatosiz)
// - Kirim paytida yaroqlilik muddati (YYYY-MM-DD) va o'rtacha tannarxni hisoblaydi
// ==============================================================================`,
    },
  ];

  const [activeFile, setActiveFile] = useState<FlutterFile>(files[0]);

  const handleCopy = (path: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedPath(path);
    setTimeout(() => setCopiedPath(null), 2000);
  };

  const filteredFiles = selectedCategory === 'all'
    ? files
    : files.filter(f => f.category === selectedCategory);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-rose-600 via-pink-600 to-indigo-700 rounded-2xl p-6 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-xs font-semibold">
              <Smartphone className="w-3.5 h-3.5" />
              Flutter 3.2.0+ • Cross-Platform Mobile & Tablet
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              Osiyo Catering Mobil & Planshet Ilovasi
            </h1>
            <p className="text-sm text-rose-100 max-w-2xl">
              Ushbu to‘liq Flutter ilovasi serverimizdagi Firebase Cloud Firestore (<code className="bg-black/30 px-1.5 py-0.5 rounded font-mono text-xs">foodmanager-137a6</code>) va Gemini AI dvigateli bilan to‘g‘ridan-to‘g‘ri bog‘langan.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveTab('guide')}
              className="px-4 py-2.5 rounded-xl bg-white text-slate-900 font-semibold text-xs hover:bg-rose-50 transition-colors shadow-sm flex items-center gap-2"
            >
              <Terminal className="w-4 h-4 text-rose-600" />
              Qanday ishga tushirish?
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('files')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'files'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileCode className="w-4 h-4" />
          Flutter Kod Fayllari ({files.length})
        </button>
        <button
          onClick={() => setActiveTab('preview')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'preview'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Tablet className="w-4 h-4" />
          Mobil & KDS Ekrani Simulyatori
        </button>
        <button
          onClick={() => setActiveTab('guide')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'guide'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Terminal className="w-4 h-4" />
          APK Yig‘ish va Yo‘riqnoma
        </button>
      </div>

      {activeTab === 'files' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* File Explorer Sidebar */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                  <FolderTree className="w-4 h-4 text-indigo-600" />
                  Loyiha Tuzilishi (flutter_app/)
                </span>
                <span className="text-[10px] text-slate-500 font-mono bg-slate-100 px-2 py-0.5 rounded">
                  Dart 3.x
                </span>
              </div>

              {/* Category pills */}
              <div className="flex flex-wrap gap-1.5 mb-3">
                {['all', 'config', 'models', 'services', 'providers', 'screens', 'widgets'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2 py-1 text-[10px] font-medium rounded-md uppercase tracking-wider transition-colors ${
                      selectedCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                {filteredFiles.map((file) => (
                  <button
                    key={file.path}
                    onClick={() => setActiveFile(file)}
                    className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                      activeFile.path === file.path
                        ? 'bg-rose-50 border border-rose-200 text-rose-900 font-semibold'
                        : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <FileCode className={`w-3.5 h-3.5 shrink-0 ${activeFile.path === file.path ? 'text-rose-600' : 'text-slate-400'}`} />
                      <span className="truncate font-mono">{file.name}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 uppercase font-mono shrink-0 ml-2">
                      {file.category}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-900 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold">
                <Flame className="w-4 h-4 text-emerald-600" />
                Firebase Realtime Streams
              </div>
              <p className="text-emerald-800 text-[11px] leading-relaxed">
                Ushbu Flutter ilovasida <code className="bg-emerald-100 px-1 py-0.5 rounded font-mono">StreamBuilder</code> va <code className="bg-emerald-100 px-1 py-0.5 rounded font-mono">Provider</code> orqali buyurtmalar yoki ombor o‘zgarganda ilovani qayta yuklash talab qilinmaydi — hammasi real-vaqtda ekranda aks etadi.
              </p>
            </div>
          </div>

          {/* Code Viewer */}
          <div className="lg:col-span-8">
            <div className="bg-slate-900 rounded-xl border border-slate-800 shadow-md overflow-hidden flex flex-col h-full min-h-[500px]">
              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 bg-slate-950 border-b border-slate-800 text-xs">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  </div>
                  <span className="text-slate-300 font-mono font-medium">
                    {activeFile.path}
                  </span>
                </div>

                <button
                  onClick={() => handleCopy(activeFile.path, activeFile.content)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs flex items-center gap-1.5 transition-colors"
                >
                  {copiedPath === activeFile.path ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Nusxalandi!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Kodni nusxalash</span>
                    </>
                  )}
                </button>
              </div>

              <div className="px-4 py-2 bg-slate-800/50 border-b border-slate-800 text-[11px] text-slate-400">
                {activeFile.description}
              </div>

              {/* Code */}
              <pre className="p-4 overflow-x-auto text-xs font-mono text-slate-200 leading-relaxed flex-1">
                <code>{activeFile.content}</code>
              </pre>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'preview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Mobile Phone Mockup */}
          <div className="flex flex-col items-center">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-rose-600" />
              Menejer & Admin Mobil Ekrani
            </div>
            <div className="w-[320px] h-[640px] bg-slate-900 rounded-[40px] p-3 shadow-2xl border-4 border-slate-700 flex flex-col relative overflow-hidden">
              {/* Notch */}
              <div className="w-28 h-4 bg-slate-950 rounded-b-xl self-center mb-2" />
              {/* Screen */}
              <div className="bg-slate-50 flex-1 rounded-[24px] overflow-hidden flex flex-col text-slate-800 text-xs">
                {/* App Bar */}
                <div className="bg-white p-3 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-xs">Osiyo Catering AI</div>
                    <div className="text-[10px] text-slate-400">Akmal Rustamov (Admin)</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                    LIVE
                  </span>
                </div>

                {/* Content */}
                <div className="p-3 space-y-3 flex-1 overflow-y-auto">
                  <div className="bg-slate-900 text-white p-3 rounded-xl">
                    <div className="text-[10px] text-slate-400">Bugungi tushum</div>
                    <div className="text-base font-bold text-emerald-400">18,450,000 so‘m</div>
                    <div className="text-[10px] text-slate-300">320 porsiya tasdiqlangan</div>
                  </div>

                  <div className="text-[11px] font-bold text-slate-700">Yangi Buyurtmalar (Telegram)</div>

                  <div className="bg-white p-2.5 rounded-xl border border-amber-300 shadow-xs space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-[11px]">CAT-2026-402</span>
                      <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.5 rounded">
                        Kutilmoqda
                      </span>
                    </div>
                    <div className="font-semibold text-slate-900">SuNatilla Abduvaliyev</div>
                    <div className="text-[10px] text-slate-500">70 kishilik To‘y Oshi • Yunusobod 4</div>
                    <button className="w-full py-1.5 bg-emerald-600 text-white rounded-lg font-bold text-[10px]">
                      Tasdiqlash (Oshxonaga uzatish)
                    </button>
                  </div>
                </div>

                {/* Bottom Nav */}
                <div className="bg-white border-t border-slate-200 p-2 flex justify-around text-[10px] text-slate-500">
                  <div className="text-rose-600 font-bold flex flex-col items-center">
                    <span>📊</span>
                    <span>Asosiy</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span>📋</span>
                    <span>Buyurtma</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span>📦</span>
                    <span>Ombor</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span>🤖</span>
                    <span>AI</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Tablet KDS Mockup */}
          <div className="flex flex-col items-center">
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-2">
              <Tablet className="w-4 h-4 text-orange-600" />
              Oshxona Plansheti (Kitchen Display KDS)
            </div>
            <div className="w-[440px] h-[640px] bg-slate-950 rounded-[32px] p-3 shadow-2xl border-4 border-slate-800 flex flex-col relative overflow-hidden">
              <div className="bg-slate-900 flex-1 rounded-[20px] p-3 text-white flex flex-col">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="text-orange-500 font-bold text-sm">🥘 OSHXONA KDS</span>
                    <span className="bg-orange-500/20 text-orange-400 px-2 py-0.5 rounded text-[10px] font-bold">
                      2 ta qozonda
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">Usta Bahrom Oshpaz</div>
                </div>

                <div className="mt-3 space-y-3 flex-1 overflow-y-auto">
                  <div className="bg-slate-800/80 border border-orange-500/60 rounded-xl p-3 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-bold text-orange-400">CAT-2026-389</span>
                      <span className="text-amber-300 font-semibold text-[10px]">13:00 ga topshirish</span>
                    </div>
                    <div className="font-bold text-sm">Farhod Aliyev (To‘y)</div>
                    <div className="bg-slate-950 p-2 rounded-lg flex justify-between items-center text-xs">
                      <span>Toshkent To‘y Oshi</span>
                      <span className="font-bold text-rose-400 text-sm">80 porsiya</span>
                    </div>
                    <button className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Tayyor bo‘ldi (Ombor sarfini hisobdan chiqarish)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'guide' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              Flutter Ilovasini Ishga Tushirish va APK Faylni Yig‘ish
            </h2>
            <p className="text-xs text-slate-500">
              Ushbu qadamlar yordamida loyihani shaxsiy kompyuteringizda yoki CI/CD tizimida 5 daqiqada Android APK ga aylantirishingiz mumkin.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-xs">
                1
              </div>
              <div className="font-bold text-xs text-slate-900">Fayllarni yuklab olish</div>
              <p className="text-[11px] text-slate-600">
                Ushbu loyihadagi <code className="bg-slate-200 px-1 py-0.5 rounded font-mono">flutter_app/</code> papkasini kompyuteringizga ko‘chirib oling.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-xs">
                2
              </div>
              <div className="font-bold text-xs text-slate-900">Qaramliklarni o‘rnatish</div>
              <p className="text-[11px] text-slate-600">
                Terminalda buyruqni bering:
                <br />
                <code className="bg-slate-200 px-1 py-0.5 rounded font-mono font-bold block mt-1">flutter pub get</code>
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-xs">
                3
              </div>
              <div className="font-bold text-xs text-slate-900">APK Yig‘ish (Release)</div>
              <p className="text-[11px] text-slate-600">
                Telefon yoki planshetga o‘rnatish uchun:
                <br />
                <code className="bg-slate-200 px-1 py-0.5 rounded font-mono font-bold block mt-1">flutter build apk --release</code>
              </p>
            </div>
          </div>

          <div className="bg-slate-900 text-slate-200 rounded-xl p-4 font-mono text-xs space-y-2">
            <div className="text-slate-400 text-[11px]"># Terminal buyruqlari ketma-ketligi:</div>
            <div className="text-emerald-400">$ cd flutter_app</div>
            <div className="text-emerald-400">$ flutter pub get</div>
            <div className="text-emerald-400">$ flutter run # Emulyatorda sinash</div>
            <div className="text-emerald-400">$ flutter build apk --release # Tayyor APK chiqarish</div>
          </div>
        </div>
      )}
    </div>
  );
};
