// ==============================================================================
// GEMINI AI MOBIL SERVISI (GeminiMobileService)
// Serverdagi `/api/gemini/parse-message` orqali mijoz xabarini tahlil qiladi.
// Internet yoki server vaqtincha uzilganda ham ilova to'xtab qolmasligi uchun
// lokal offlayn tahlilchi (_localFallbackParser) zaxira sifatida ishlaydi.
// ==============================================================================

import 'dart:convert';
import 'package:http/http.dart' as http;

class GeminiMobileService {
  /// Backend manzili (`flutter run --dart-define=API_BASE_URL=https://...` orqali almashtirish mumkin)
  final String backendBaseUrl;

  GeminiMobileService({
    String? backendBaseUrl,
  }) : backendBaseUrl = backendBaseUrl ??
            const String.fromEnvironment(
              'API_BASE_URL',
              defaultValue: 'https://ais-pre-gcxhovtmde6zhcgayybnot-73990380390.asia-southeast1.run.app',
            );

  /// Mijoz erkin matnli xabarini AI orqali tahlil qilish (Telegram / Instagram / qo'ng'iroq)
  Future<Map<String, dynamic>> parseClientMessage(String rawMessage) async {
    try {
      final response = await http
          .post(
            Uri.parse('$backendBaseUrl/api/gemini/parse-message'),
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({'message': rawMessage}),
          )
          .timeout(const Duration(seconds: 10));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body) as Map<String, dynamic>;
        if (data['success'] == true && data['data'] is Map<String, dynamic>) {
          return data['data'] as Map<String, dynamic>;
        }
      }
      return _localFallbackParser(rawMessage);
    } catch (_) {
      // Serverga ulanish imkoni bo'lmasa lokal xavfsiz tahlilchiga o'tamiz
      return _localFallbackParser(rawMessage);
    }
  }

  /// Tarmoq uzilganida ham ilova ishlashini ta'minlaydigan tezkor regex tahlilchi
  Map<String, dynamic> _localFallbackParser(String text) {
    int portions = 50;
    final portionMatch = RegExp(r'(\d+)\s*(?:kishi|kishiga|porsiya|ta)').firstMatch(text);
    if (portionMatch != null) {
      portions = int.tryParse(portionMatch.group(1) ?? '50') ?? 50;
    }

    String phone = '+998 90 000-00-00';
    final phoneMatch = RegExp(r'(?:\+998|998)?[\s-]?(\d{2})[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})').firstMatch(text);
    if (phoneMatch != null) {
      phone = '+998 ${phoneMatch.group(1)} ${phoneMatch.group(2)}-${phoneMatch.group(3)}-${phoneMatch.group(4)}';
    }

    final lower = text.toLowerCase();
    final List<String> detected = [];
    if (lower.contains('osh') || lower.contains('palov')) detected.add('To‘y Oshi');
    if (lower.contains('kvesk') || lower.contains('kiyev') || lower.contains('katlet')) detected.add('Kiyevskiy Kotlet');
    if (lower.contains('say')) detected.add('Say');
    if (lower.contains('shorva') || lower.contains('sho‘rva') || lower.contains('suyuq')) detected.add('Sho‘rva');
    if (detected.isEmpty) detected.add('Asosiy Taom');

    return {
      'clientName': 'Mobil / Telegram Mijoz',
      'phone': phone,
      'portions': portions,
      'detectedDishes': detected,
      'eventDate': DateTime.now().add(const Duration(days: 1)).toIso8601String().substring(0, 10),
      'eventTime': '13:00',
      'deliveryAddress': 'Toshkent shahri',
    };
  }
}
