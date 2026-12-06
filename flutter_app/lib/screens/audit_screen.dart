import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/catering_provider.dart';
import '../models/audit_log.dart';

class AuditScreen extends StatefulWidget {
  const AuditScreen({super.key});

  @override
  State<AuditScreen> createState() => _AuditScreenState();
}

class _AuditScreenState extends State<AuditScreen> {
  String _selectedModule = 'all';

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();

    final filteredLogs = provider.auditLogs.where((log) {
      if (_selectedModule == 'all') return true;
      return log.module == _selectedModule;
    }).toList();

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Page Header
            Row(
              mainAxisAlignment: MainAxisAlignment.between,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Audit Jurnali va Xavfsizlik Tarixi',
                      style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: Color(0xFF0F172A)),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'O‘zgarmas tizim jurnali: har bir operatsiya, narx o‘zgarishi va buyurtma tasdiqlari',
                      style: TextStyle(fontSize: 13, color: Colors.grey.shade600),
                    ),
                  ],
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF1F5F9),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: Colors.grey.shade300),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.shield_outlined, size: 16, color: Color(0xFF0F172A)),
                      const SizedBox(width: 6),
                      Text('${provider.auditLogs.length} ta yozuv', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),

            // Module filter tabs
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: Colors.grey.shade200),
              ),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _buildModuleChip('all', 'Barchasi (${provider.auditLogs.length})'),
                    _buildModuleChip('orders', 'Buyurtmalar'),
                    _buildModuleChip('inventory', 'Ombor'),
                    _buildModuleChip('forecast', 'Prognoz'),
                    _buildModuleChip('finance', 'Moliya'),
                    _buildModuleChip('menu', 'Menyu & Retseptlar'),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),

            // Audit jurnali yozuvlari (bo'sh bo'lsa tushunarli xabar ko'rsatamiz)
            Container(
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: Colors.grey.shade200),
              ),
              child: filteredLogs.isEmpty
                  ? const Padding(
                      padding: EdgeInsets.all(36),
                      child: Center(
                        child: Text(
                          'Hozircha bu modul bo‘yicha audit yozuvlari mavjud emas',
                          style: TextStyle(color: Colors.grey, fontSize: 13),
                        ),
                      ),
                    )
                  : ListView.separated(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: filteredLogs.length,
                      separatorBuilder: (_, __) => const Divider(height: 1),
                      itemBuilder: (context, index) {
                  final log = filteredLogs[index];
                  return Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF1F5F9),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: const Icon(Icons.history, size: 16, color: Color(0xFF475569)),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Text(
                                    log.action,
                                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13, color: Color(0xFF0F172A), fontFamily: 'monospace'),
                                  ),
                                  const SizedBox(width: 8),
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFF1F5F9),
                                      borderRadius: BorderRadius.circular(4),
                                    ),
                                    child: Text(
                                      log.module.toUpperCase(),
                                      style: const TextStyle(fontSize: 9, fontWeight: FontWeight.bold, color: Color(0xFF64748B)),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(log.details, style: const TextStyle(fontSize: 12.5, color: Color(0xFF334155))),
                              if (log.oldValue != null || log.newValue != null) ...[
                                const SizedBox(height: 4),
                                Text(
                                  'O‘zgarish: ${log.oldValue ?? "yo‘q"} → ${log.newValue ?? "yo‘q"}',
                                  style: TextStyle(fontSize: 11, color: Colors.blueGrey.shade600, fontStyle: FontStyle.italic),
                                ),
                              ],
                            ],
                          ),
                        ),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(log.performedByName, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12)),
                            const SizedBox(height: 2),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                              decoration: BoxDecoration(
                                color: log.performedByRole == 'admin' ? const Color(0xFFFEE2E2) : const Color(0xFFFEF3C7),
                                borderRadius: BorderRadius.circular(4),
                              ),
                              child: Text(
                                log.performedByRole.toUpperCase(),
                                style: TextStyle(
                                  fontSize: 9,
                                  fontWeight: FontWeight.bold,
                                  color: log.performedByRole == 'admin' ? const Color(0xFFDC2626) : const Color(0xFFD97706),
                                ),
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(log.timestamp, style: TextStyle(fontSize: 10, color: Colors.grey.shade500)),
                          ],
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildModuleChip(String modId, String label) {
    final isSelected = _selectedModule == modId;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: ChoiceChip(
        label: Text(label, style: TextStyle(fontSize: 12, color: isSelected ? Colors.white : Colors.black87)),
        selected: isSelected,
        selectedColor: const Color(0xFF0F172A),
        onSelected: (_) => setState(() => _selectedModule = modId),
      ),
    );
  }
}
