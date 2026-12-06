// ==============================================================================
// OSIYO CATERING AI — FLUTTER MOBIL VA PLANSHET ILOVASI (main.dart)
// - Ilova ishga tushganda Firebase Cloud Firestore loyihasiga ulanadi
// - CateringProvider orqali real-vaqtli ma'lumotlar oqimini (Stream) boshqaradi
// - MainShellScreen ichida Admin, Menejer va Oshpaz KDS ekranlarini ochadi
// ==============================================================================
import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:provider/provider.dart';
import 'package:google_fonts/google_fonts.dart';
import 'config/firebase_options.dart';
import 'providers/catering_provider.dart';
import 'screens/main_shell.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Firebase ni maxsus Database ID bilan ishga tushirish
  try {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
  } catch (e) {
    debugPrint('Firebase init notice: $e');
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
}
