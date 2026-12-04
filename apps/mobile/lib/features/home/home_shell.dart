import 'package:flutter/material.dart';
import '../auth/auth_repository.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({
    required this.repository,
    required this.onSignedOut,
    super.key,
  });

  final AuthRepository repository;
  final VoidCallback onSignedOut;

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _selectedIndex = 0;
  Map<String, dynamic>? _profile;

  static const _destinations = [
    (label: 'Home', icon: Icons.dashboard_outlined),
    (label: 'Planner', icon: Icons.calendar_month_outlined),
    (label: 'Library', icon: Icons.video_library_outlined),
    (label: 'Channels', icon: Icons.account_tree_outlined),
    (label: 'Account', icon: Icons.person_outline),
  ];

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  Future<void> _loadProfile() async {
    try {
      final profile = await widget.repository.currentUser();
      if (mounted) setState(() => _profile = profile);
    } catch (_) {
      // The API response is rechecked on the next authenticated request.
    }
  }

  @override
  Widget build(BuildContext context) {
    final name = (_profile?['user'] as Map?)?['name'] as String? ?? 'creator';
    final title = _destinations[_selectedIndex].label;
    return Scaffold(
      appBar: AppBar(
        title: const Text('ClipFlow',
            style: TextStyle(fontWeight: FontWeight.w800)),
        actions: [
          IconButton(
            tooltip: 'Sign out',
            onPressed: () async {
              await widget.repository.logout();
              widget.onSignedOut();
            },
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: _selectedIndex == 0
          ? _Overview(name: name)
          : _ComingSoon(title: title),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: (index) =>
            setState(() => _selectedIndex = index),
        destinations: _destinations
            .map((item) => NavigationDestination(
                  icon: Icon(item.icon),
                  label: item.label,
                ))
            .toList(),
      ),
    );
  }
}

class _Overview extends StatelessWidget {
  const _Overview({required this.name});
  final String name;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text('Welcome back, $name',
            style: Theme.of(context).textTheme.headlineSmall
                ?.copyWith(fontWeight: FontWeight.w800)),
        const SizedBox(height: 8),
        const Text('Your content workspace, wherever you create.'),
        const SizedBox(height: 24),
        const _FeatureCard(
          icon: Icons.calendar_month_outlined,
          title: 'Plan your content',
          subtitle: 'Your publishing calendar will appear here.',
        ),
        const _FeatureCard(
          icon: Icons.video_library_outlined,
          title: 'Manage your media',
          subtitle: 'Upload and organise videos from your device.',
        ),
        const _FeatureCard(
          icon: Icons.share_outlined,
          title: 'Publish across channels',
          subtitle: 'Manage connected social accounts in one workspace.',
        ),
        const _FeatureCard(
          icon: Icons.credit_card_outlined,
          title: 'Manage your subscription',
          subtitle: 'Monthly and annual plans will be available here.',
        ),
      ],
    );
  }
}

class _FeatureCard extends StatelessWidget {
  const _FeatureCard({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  final IconData icon;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: ListTile(
        leading: Icon(icon, color: Theme.of(context).colorScheme.primary),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text(subtitle),
      ),
    );
  }
}

class _ComingSoon extends StatelessWidget {
  const _ComingSoon({required this.title});
  final String title;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.construction_outlined, size: 42),
            const SizedBox(height: 12),
            Text(title, style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 8),
            const Text('This mobile feature is being connected to the ClipFlow service.'),
          ],
        ),
      ),
    );
  }
}
