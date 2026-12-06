import 'package:flutter/material.dart';

class OrderStatusBadge extends StatelessWidget {
  final String status;

  const OrderStatusBadge({super.key, required this.status});

  @override
  Widget build(BuildContext context) {
    Color bg;
    Color text;
    String label;
    IconData icon;

    switch (status) {
      case 'review_pending':
        bg = const Color(0xFFFEF3C7);
        text = const Color(0xFFD97706);
        label = 'Tekshirilmoqda';
        icon = Icons.hourglass_top_rounded;
        break;
      case 'confirmed':
        bg = const Color(0xFFDBEAFE);
        text = const Color(0xFF2563EB);
        label = 'Tasdiqlandi';
        icon = Icons.check_circle_outline_rounded;
        break;
      case 'in_preparation':
        bg = const Color(0xFFFFEDD5);
        text = const Color(0xFFEA580C);
        label = 'Tayyorlanmoqda';
        icon = Icons.soup_kitchen_rounded;
        break;
      case 'ready':
        bg = const Color(0xFFDCFCE7);
        text = const Color(0xFF16A34A);
        label = 'Tayyor';
        icon = Icons.done_all_rounded;
        break;
      case 'delivered':
        bg = const Color(0xFFF3F4F6);
        text = const Color(0xFF4B5563);
        label = 'Yetkazildi';
        icon = Icons.local_shipping_outlined;
        break;
      default:
        bg = const Color(0xFFFEE2E2);
        text = const Color(0xFFDC2626);
        label = 'Bekor qilingan';
        icon = Icons.cancel_outlined;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: text.withOpacity(0.3), width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: text),
          const SizedBox(width: 4),
          Text(
            label,
            style: TextStyle(
              color: text,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
