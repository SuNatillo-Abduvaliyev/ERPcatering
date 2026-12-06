// ==============================================================================
// ASOSIY NAVIGATSIYA QOBIG'I (MainShellScreen)
// - Desktop / Planshetlarda chap tarafdagi qora Sidebar menyu orqali ishlaydi
// - Telefonlarda pastki BottomNavigationBar va chap Drawer menyu ochiladi
// - Yuqoridagi rol tanlagich orqali Admin, Menejer yoki Oshpaz rejimiga o'tiladi
// ==============================================================================
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/catering_provider.dart';
import 'dashboard_screen.dart';
import 'kitchen_kds_screen.dart';
import 'menu_screen.dart';
import 'inventory_screen.dart';
import 'orders_screen.dart';
import 'ai_forecast_screen.dart';
import 'finance_screen.dart';
import 'integrations_screen.dart';
import 'audit_screen.dart';

class MainShellScreen extends StatefulWidget {
  const MainShellScreen({super.key});

  @override
  State<MainShellScreen> createState() => _MainShellScreenState();
}

class _MainShellScreenState extends State<MainShellScreen> {
  int _selectedIndex = 0;

  final List<String> _titles = [
    'Boshqaruv paneli',
    'Oshxona KDS Ekrani',
    'Menyu & Retseptlar',
    'Ombor & Xomashyo',
    'Buyurtmalar & Mijozlar',
    'AI Prognoz & Xaridlar',
    'Kassa & Moliya',
    'Telegram & Instagram AI',
    'Audit jurnali',
  ];

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<CateringProvider>();
    final isDesktop = MediaQuery.of(context).size.width >= 900;

    final List<Widget> screens = [
      DashboardScreen(onNavigateToTab: (idx) => setState(() => _selectedIndex = idx)),
      const KitchenKdsScreen(),
      const MenuRecipesScreen(),
      const InventoryScreen(),
      const OrdersScreen(),
      const AiForecastScreen(),
      const FinanceScreen(),
      const IntegrationsScreen(),
      const AuditScreen(),
    ];

    if (isDesktop) {
      // Desktop / Tablet layout: Dark Slate Sidebar on the Left, Header + Screen on the Right
      return Scaffold(
        backgroundColor: const Color(0xFFF8FAFC),
        body: Row(
          children: [
            _buildDesktopSidebar(provider),
            Expanded(
              child: Column(
                children: [
                  _buildDesktopHeader(provider),
                  Expanded(child: screens[_selectedIndex]),
                ],
              ),
            ),
          ],
        ),
      );
    } else {
      // Mobile Layout: Top AppBar + Drawer + Active Screen
      return Scaffold(
        backgroundColor: const Color(0xFFF8FAFC),
        appBar: AppBar(
          title: Text(
            _titles[_selectedIndex],
            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
          ),
          backgroundColor: Colors.white,
          foregroundColor: const Color(0xFF0F172A),
          elevation: 0.5,
          actions: [
            _buildRoleSelector(provider),
            const SizedBox(width: 8),
          ],
        ),
        drawer: Drawer(
          child: _buildDrawerContent(provider),
        ),
        body: screens[_selectedIndex],
        bottomNavigationBar: BottomNavigationBar(
          currentIndex: _selectedIndex > 4 ? 0 : _selectedIndex,
          onTap: (idx) => setState(() => _selectedIndex = idx),
          type: BottomNavigationBarType.fixed,
          selectedItemColor: const Color(0xFFE11D48),
          unselectedItemColor: Colors.grey.shade500,
          backgroundColor: Colors.white,
          selectedFontSize: 11,
          unselectedFontSize: 11,
          items: [
            const BottomNavigationBarItem(icon: Icon(Icons.dashboard_outlined), label: 'Dashboard'),
            const BottomNavigationBarItem(icon: Icon(Icons.menu_book_outlined), label: 'Menyu'),
            const BottomNavigationBarItem(icon: Icon(Icons.inventory_2_outlined), label: 'Ombor'),
            BottomNavigationBarItem(
              icon: Badge(
                label: Text('${provider.pendingOrders.length}'),
                isLabelVisible: provider.pendingOrders.isNotEmpty,
                child: const Icon(Icons.receipt_long_outlined),
              ),
              label: 'Buyurtma',
            ),
            const BottomNavigationBarItem(icon: Icon(Icons.auto_awesome_outlined), label: 'AI Prognoz'),
          ],
        ),
      );
    }
  }

  Widget _buildDesktopSidebar(CateringProvider provider) {
    final navItems = [
      {'title': 'Boshqaruv paneli', 'icon': Icons.dashboard_outlined, 'roles': [UserRole.admin, UserRole.manager, UserRole.chef]},
      {'title': 'Oshxona KDS', 'icon': Icons.soup_kitchen_outlined, 'roles': [UserRole.admin, UserRole.manager, UserRole.chef], 'badge': provider.kitchenOrders.length},
      {'title': 'Menyu & Retseptlar', 'icon': Icons.restaurant_menu_outlined, 'roles': [UserRole.admin, UserRole.manager, UserRole.chef]},
      {'title': 'Ombor & Xomashyo', 'icon': Icons.inventory_2_outlined, 'roles': [UserRole.admin, UserRole.manager, UserRole.chef], 'badge': provider.deficitItems.length},
      {'title': 'Buyurtmalar & Mijozlar', 'icon': Icons.shopping_bag_outlined, 'roles': [UserRole.admin, UserRole.manager, UserRole.chef], 'badge': provider.pendingOrders.length},
      {'title': 'AI Prognoz & Xaridlar', 'icon': Icons.auto_awesome_outlined, 'roles': [UserRole.admin, UserRole.manager, UserRole.chef], 'badge': provider.forecast.status != 'final_approved' ? 1 : 0},
      {'title': 'Kassa & Moliya', 'icon': Icons.account_balance_wallet_outlined, 'roles': [UserRole.admin, UserRole.manager]},
      {'title': 'Telegram & Instagram AI', 'icon': Icons.smart_toy_outlined, 'roles': [UserRole.admin, UserRole.manager, UserRole.chef]},
      {'title': 'Audit jurnali', 'icon': Icons.history, 'roles': [UserRole.admin, UserRole.manager, UserRole.chef]},
    ];

    return Container(
      width: 260,
      color: const Color(0xFF0F172A),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Logo & Title
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 18),
            child: Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE11D48),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Icon(Icons.restaurant, color: Colors.white, size: 20),
                ),
                const SizedBox(width: 12),
                const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Osiyo Catering AI',
                      style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16),
                    ),
                    Text(
                      'ERP & KDS Boshqaruv',
                      style: TextStyle(color: Colors.white54, fontSize: 11),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const Divider(color: Color(0xFF1E293B), height: 1),

          // User role banner
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text('Ruxsat darajasi:', style: TextStyle(color: Colors.white54, fontSize: 11)),
                Text(
                  provider.currentRole.name.toUpperCase(),
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 11),
                ),
              ],
            ),
          ),
          const Divider(color: Color(0xFF1E293B), height: 1),

          // Navigation links
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              itemCount: navItems.length,
              itemBuilder: (context, index) {
                final item = navItems[index];
                final allowedRoles = item['roles'] as List<UserRole>;
                final isAllowed = allowedRoles.contains(provider.currentRole);
                final isSelected = _selectedIndex == index;
                final badgeCount = item['badge'] as int?;

                if (!isAllowed) {
                  return Container(
                    margin: const EdgeInsets.symmetric(vertical: 2),
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(borderRadius: BorderRadius.circular(8)),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.between,
                      children: [
                        Row(
                          children: [
                            Icon(item['icon'] as IconData, size: 18, color: const Color(0xFF475569)),
                            const SizedBox(width: 12),
                            Text(item['title'] as String, style: const TextStyle(color: Color(0xFF475569), fontSize: 13)),
                          ],
                        ),
                        const Icon(Icons.lock_outline, size: 14, color: Color(0xFF475569)),
                      ],
                    ),
                  );
                }

                return Container(
                  margin: const EdgeInsets.symmetric(vertical: 2),
                  decoration: BoxDecoration(
                    color: isSelected ? const Color(0xFF1E293B) : Colors.transparent,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: ListTile(
                    dense: true,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    leading: Icon(
                      item['icon'] as IconData,
                      size: 18,
                      color: isSelected ? const Color(0xFF818CF8) : const Color(0xFF94A3B8),
                    ),
                    title: Text(
                      item['title'] as String,
                      style: TextStyle(
                        color: isSelected ? Colors.white : const Color(0xFFCBD5E1),
                        fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
                        fontSize: 13,
                      ),
                    ),
                    trailing: badgeCount != null && badgeCount > 0
                        ? Container(
                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                            decoration: BoxDecoration(
                              color: const Color(0xFF6366F1).withOpacity(0.2),
                              borderRadius: BorderRadius.circular(6),
                            ),
                            child: Text(
                              '$badgeCount',
                              style: const TextStyle(color: Color(0xFF818CF8), fontSize: 10, fontWeight: FontWeight.bold),
                            ),
                          )
                        : null,
                    onTap: () => setState(() => _selectedIndex = index),
                  ),
                );
              },
            ),
          ),

          // System footer status
          Container(
            padding: const EdgeInsets.all(16),
            decoration: const BoxDecoration(
              border: Border(top: BorderSide(color: Color(0xFF1E293B))),
            ),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    Text('Firebase:', style: TextStyle(color: Colors.white54, fontSize: 11)),
                    Text('Firestore (Faol)', style: TextStyle(color: Color(0xFF34D399), fontSize: 11, fontWeight: FontWeight.bold)),
                  ],
                ),
                SizedBox(height: 4),
                Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    Text('AI Dvigateli:', style: TextStyle(color: Colors.white54, fontSize: 11)),
                    Text('Gemini 2.5 Flash', style: TextStyle(color: Color(0xFF818CF8), fontSize: 11, fontWeight: FontWeight.bold)),
                  ],
                ),
                SizedBox(height: 4),
                Row(
                  mainAxisAlignment: MainAxisAlignment.between,
                  children: [
                    Text('Telegram Bot:', style: TextStyle(color: Colors.white54, fontSize: 11)),
                    Text('@OsiyoDeliveryBot', style: TextStyle(color: Color(0xFF38BDF8), fontSize: 11, fontWeight: FontWeight.bold)),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildDesktopHeader(CateringProvider provider) {
    return Container(
      height: 60,
      padding: const EdgeInsets.symmetric(horizontal: 24),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(bottom: BorderSide(color: Color(0xFFE2E8F0))),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              Text(
                _titles[_selectedIndex],
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: Color(0xFF0F172A)),
              ),
              const SizedBox(width: 14),
              if (provider.pendingOrders.isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(6),
                    border: Border.all(color: const Color(0xFFFECACA)),
                  ),
                  child: Row(
                    children: [
                      const CircleAvatar(radius: 3, backgroundColor: Color(0xFFEF4444)),
                      const SizedBox(width: 5),
                      Text(
                        '${provider.pendingOrders.length} ta yangi buyurtma kutilmoqda',
                        style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Color(0xFFDC2626)),
                      ),
                    ],
                  ),
                ),
            ],
          ),
          Row(
            children: [
              _buildRoleSelector(provider),
              const SizedBox(width: 14),
              CircleAvatar(
                radius: 16,
                backgroundColor: const Color(0xFFE11D48),
                child: Text(
                  provider.currentUserName.substring(0, 1),
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 13),
                ),
              ),
              const SizedBox(width: 10),
              Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    provider.currentUserName,
                    style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12.5, color: Color(0xFF0F172A)),
                  ),
                  Text(
                    provider.roleDisplayName,
                    style: TextStyle(fontSize: 10.5, color: Colors.grey.shade500),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildRoleSelector(CateringProvider provider) {
    return PopupMenuButton<UserRole>(
      initialValue: provider.currentRole,
      onSelected: (role) => provider.switchRole(role),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: const Color(0xFFF1F5F9),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: Colors.grey.shade300),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              provider.currentRole == UserRole.admin
                  ? Icons.admin_panel_settings
                  : provider.currentRole == UserRole.manager
                      ? Icons.manage_accounts
                      : Icons.soup_kitchen,
              size: 16,
              color: const Color(0xFF0F172A),
            ),
            const SizedBox(width: 6),
            Text(
              provider.currentRole.name.toUpperCase(),
              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 11, color: Color(0xFF0F172A)),
            ),
            const Icon(Icons.arrow_drop_down, size: 16, color: Color(0xFF0F172A)),
          ],
        ),
      ),
      itemBuilder: (context) => [
        const PopupMenuItem(value: UserRole.admin, child: Text('Admin (Boshqaruvchi)')),
        const PopupMenuItem(value: UserRole.manager, child: Text('Menejer (Sotuv & Ombor)')),
        const PopupMenuItem(value: UserRole.chef, child: Text('Bosh Oshpaz (Oshxona & KDS)')),
      ],
    );
  }

  Widget _buildDrawerContent(CateringProvider provider) {
    return ListView(
      padding: EdgeInsets.zero,
      children: [
        DrawerHeader(
          decoration: const BoxDecoration(color: Color(0xFF0F172A)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              const Text('Osiyo Catering AI', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18)),
              const SizedBox(height: 4),
              Text(provider.currentUserName, style: const TextStyle(color: Colors.white70, fontSize: 13)),
              Text(provider.roleDisplayName, style: const TextStyle(color: Colors.white38, fontSize: 11)),
            ],
          ),
        ),
        ..._titles.asMap().entries.map((entry) {
          final index = entry.key;
          final title = entry.value;
          return ListTile(
            title: Text(title, style: TextStyle(fontWeight: _selectedIndex == index ? FontWeight.bold : FontWeight.normal)),
            selected: _selectedIndex == index,
            onTap: () {
              setState(() => _selectedIndex = index);
              Navigator.pop(context);
            },
          );
        }),
      ],
    );
  }
}
