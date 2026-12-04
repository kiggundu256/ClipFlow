import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import '../auth/auth_repository.dart';
import '../creator/creator_repository.dart';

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
  late final CreatorRepository _creator;
  int _selectedIndex = 0;
  int _refreshKey = 0;
  Map<String, dynamic>? _profile;
  bool _signingOut = false;

  static const _destinations = [
    (label: 'Home', icon: Icons.dashboard_outlined),
    (label: 'Planner', icon: Icons.calendar_month_outlined),
    (label: 'Library', icon: Icons.video_library_outlined),
    (label: 'Channels', icon: Icons.account_tree_outlined),
    (label: 'Account', icon: Icons.person_outline),
  ];

  String? get _workspaceId {
    final workspaces = _profile?['workspaces'];
    if (workspaces is List && workspaces.isNotEmpty && workspaces.first is Map) {
      final id = (workspaces.first as Map)['id'];
      return id is String ? id : null;
    }
    return null;
  }

  @override
  void initState() {
    super.initState();
    _creator = CreatorRepository(widget.repository.apiClient);
    _loadProfile();
  }

  Future<void> _loadProfile() async {
    try {
      final profile = await widget.repository.currentUser();
      if (mounted) { setState(() { _profile = profile; }); }
    } catch (_) {
      if (mounted) { setState(() { _profile = null; }); }
    }
  }

  Future<void> _signOut() async {
    if (_signingOut) { return; }
    setState(() => _signingOut = true);
    await widget.repository.logout();
    if (mounted) { widget.onSignedOut(); }
  }

  void _refresh() => setState(() => _refreshKey++);

  Future<void> _createDraft() async {
    final workspaceId = _workspaceId;
    if (workspaceId == null) { return; }
    final controller = TextEditingController();
    final caption = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Create a draft'),
        content: TextField(
          controller: controller,
          autofocus: true,
          maxLines: 5,
          maxLength: 2200,
          decoration: const InputDecoration(
            hintText: 'Write your post caption…',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, controller.text.trim()), child: const Text('Save draft')),
        ],
      ),
    );
    controller.dispose();
    if (caption == null || caption.isEmpty || !mounted) { return; }
    try {
      await _creator.createDraft(workspaceId, caption);
      if (!mounted) { return; }
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Draft saved')));
    } on DioException catch (error) {
      if (!mounted) { return; }
      final body = error.response?.data;
      final message = body is Map && body['error'] is String ? body['error'] as String : 'Could not save the draft';
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = _profile?['user'];
    final name = user is Map && user['name'] is String ? user['name'] as String : 'creator';
    final title = _destinations[_selectedIndex].label;
    return Scaffold(
      appBar: AppBar(
        title: Text('ClipFlow · $title', style: const TextStyle(fontWeight: FontWeight.w800)),
        actions: [
          IconButton(tooltip: 'Refresh', onPressed: _refresh, icon: const Icon(Icons.refresh)),
          IconButton(
            tooltip: 'Sign out',
            onPressed: _signingOut ? null : _signOut,
            icon: _signingOut ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.logout),
          ),
        ],
      ),
      body: _workspaceId == null
          ? const _EmptyState(title: 'Workspace unavailable', message: 'Your creator workspace could not be loaded. Refresh to try again.')
          : IndexedStack(
              index: _selectedIndex,
              children: [
                _Dashboard(name: name, creator: _creator, workspaceId: _workspaceId!, refreshKey: _refreshKey, onRetry: _refresh),
                _PostsScreen(creator: _creator, workspaceId: _workspaceId!, refreshKey: _refreshKey),
                _MediaScreen(creator: _creator, workspaceId: _workspaceId!, refreshKey: _refreshKey),
                _ChannelsScreen(creator: _creator, workspaceId: _workspaceId!, refreshKey: _refreshKey),
                _AccountScreen(profile: _profile ?? const {}),
              ],
            ),
      floatingActionButton: _selectedIndex == 1 && _workspaceId != null
          ? FloatingActionButton.extended(onPressed: _createDraft, icon: const Icon(Icons.add), label: const Text('New draft'))
          : null,
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: (index) => setState(() => _selectedIndex = index),
        destinations: _destinations.map((item) => NavigationDestination(icon: Icon(item.icon), label: item.label)).toList(),
      ),
    );
  }
}

class _Dashboard extends StatelessWidget {
  const _Dashboard({required this.name, required this.creator, required this.workspaceId, required this.refreshKey, required this.onRetry});
  final String name;
  final CreatorRepository creator;
  final String workspaceId;
  final int refreshKey;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<Object>>(
      key: ValueKey(refreshKey),
      future: Future.wait<Object>([creator.posts(workspaceId), creator.media(workspaceId), creator.channels(workspaceId)]),
      builder: (context, snapshot) {
        if (snapshot.hasError) { return _LoadError(onRetry: onRetry); }
        if (!snapshot.hasData) { return const Center(child: CircularProgressIndicator()); }
        final posts = snapshot.data![0] as List<Map<String, dynamic>>;
        final media = snapshot.data![1] as List<Map<String, dynamic>>;
        final channels = snapshot.data![2] as List<Map<String, dynamic>>;
        final scheduled = posts.where((post) => post['status'] == 'SCHEDULED' || post['status'] == 'QUEUED').length;
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text('Welcome back, $name', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
            const SizedBox(height: 6),
            const Text('Your content workspace, wherever you create.'),
            const SizedBox(height: 22),
            Row(children: [
              Expanded(child: _MetricCard(label: 'Posts', value: posts.length.toString(), icon: Icons.post_add_outlined)),
              const SizedBox(width: 10),
              Expanded(child: _MetricCard(label: 'Scheduled', value: scheduled.toString(), icon: Icons.schedule)),
            ]),
            const SizedBox(height: 10),
            Row(children: [
              Expanded(child: _MetricCard(label: 'Media', value: media.length.toString(), icon: Icons.video_library_outlined)),
              const SizedBox(width: 10),
              Expanded(child: _MetricCard(label: 'Channels', value: channels.length.toString(), icon: Icons.share_outlined)),
            ]),
            const SizedBox(height: 22),
            Text('Recent posts', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 8),
            if (posts.isEmpty) const _EmptyState(title: 'Your planner is ready', message: 'Create your first draft from the Planner tab.'),
            ...posts.take(4).map((post) => _PostTile(post: post)),
          ],
        );
      },
    );
  }
}

class _PostsScreen extends StatelessWidget {
  const _PostsScreen({required this.creator, required this.workspaceId, required this.refreshKey});
  final CreatorRepository creator;
  final String workspaceId;
  final int refreshKey;

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
    key: ValueKey(refreshKey),
    future: creator.posts(workspaceId),
    builder: (context, snapshot) {
      if (snapshot.hasError) { return const _EmptyState(title: 'Could not load posts', message: 'Check your connection and refresh.'); }
      if (!snapshot.hasData) { return const Center(child: CircularProgressIndicator()); }
      if (snapshot.data!.isEmpty) { return const _EmptyState(title: 'No posts yet', message: 'Create your first draft to start planning content.'); }
      return ListView(padding: const EdgeInsets.all(16), children: snapshot.data!.map((post) => _PostTile(post: post)).toList());
    },
  );
}

class _PostTile extends StatelessWidget {
  const _PostTile({required this.post});
  final Map<String, dynamic> post;

  @override
  Widget build(BuildContext context) {
    final caption = post['caption'] is String && (post['caption'] as String).isNotEmpty ? post['caption'] as String : 'Untitled post';
    final status = post['status']?.toString() ?? 'DRAFT';
    final scheduledAt = post['scheduledAt']?.toString();
    final date = scheduledAt == null ? 'Not scheduled' : DateTime.tryParse(scheduledAt)?.toLocal().toString().substring(0, 16) ?? 'Scheduled';
    return Card(
      margin: const EdgeInsets.only(bottom: 10),
      child: ListTile(
        leading: const CircleAvatar(child: Icon(Icons.article_outlined)),
        title: Text(caption, maxLines: 2, overflow: TextOverflow.ellipsis),
        subtitle: Text('$status · $date'),
      ),
    );
  }
}

class _MediaScreen extends StatelessWidget {
  const _MediaScreen({required this.creator, required this.workspaceId, required this.refreshKey});
  final CreatorRepository creator;
  final String workspaceId;
  final int refreshKey;

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
    key: ValueKey(refreshKey),
    future: creator.media(workspaceId),
    builder: (context, snapshot) {
      if (snapshot.hasError) { return const _EmptyState(title: 'Could not load media', message: 'Check your connection and refresh.'); }
      if (!snapshot.hasData) { return const Center(child: CircularProgressIndicator()); }
      if (snapshot.data!.isEmpty) { return const _EmptyState(title: 'Your media library is empty', message: 'Video uploads will appear here when storage is configured.'); }
      return ListView(padding: const EdgeInsets.all(16), children: snapshot.data!.map((asset) => Card(
        child: ListTile(
          leading: const CircleAvatar(child: Icon(Icons.video_file_outlined)),
          title: Text(asset['fileName']?.toString() ?? 'Media file'),
          subtitle: Text(asset['mimeType']?.toString() ?? 'Unknown format'),
        ),
      )).toList());
    },
  );
}

class _ChannelsScreen extends StatelessWidget {
  const _ChannelsScreen({required this.creator, required this.workspaceId, required this.refreshKey});
  final CreatorRepository creator;
  final String workspaceId;
  final int refreshKey;

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
    key: ValueKey(refreshKey),
    future: creator.channels(workspaceId),
    builder: (context, snapshot) {
      if (snapshot.hasError) { return const _EmptyState(title: 'Could not load channels', message: 'Check your connection and refresh.'); }
      if (!snapshot.hasData) { return const Center(child: CircularProgressIndicator()); }
      if (snapshot.data!.isEmpty) { return const _EmptyState(title: 'No social channels connected', message: 'Connect TikTok, Instagram or YouTube to manage publishing destinations.'); }
      return ListView(padding: const EdgeInsets.all(16), children: snapshot.data!.map((channel) {
        final platform = channel['platform']?.toString() ?? 'SOCIAL';
        final account = channel['username']?.toString() ?? channel['displayName']?.toString() ?? 'Connected account';
        return Card(child: ListTile(leading: const CircleAvatar(child: Icon(Icons.public)), title: Text(platform), subtitle: Text(account)));
      }).toList());
    },
  );
}

class _AccountScreen extends StatelessWidget {
  const _AccountScreen({required this.profile});
  final Map<String, dynamic> profile;

  @override
  Widget build(BuildContext context) {
    final user = profile['user'] is Map ? profile['user'] as Map : const {};
    final workspaces = profile['workspaces'] is List ? profile['workspaces'] as List : const [];
    final workspace = workspaces.isNotEmpty && workspaces.first is Map ? workspaces.first as Map : const {};
    return ListView(padding: const EdgeInsets.all(20), children: [
      const CircleAvatar(radius: 30, child: Icon(Icons.person_outline, size: 30)),
      const SizedBox(height: 12),
      Text(user['name']?.toString() ?? 'ClipFlow user', style: Theme.of(context).textTheme.titleLarge),
      Text(user['email']?.toString() ?? ''),
      const Divider(height: 32),
      ListTile(title: const Text('Workspace'), subtitle: Text(workspace['name']?.toString() ?? 'No workspace')),
      ListTile(title: const Text('Your role'), subtitle: Text(workspace['role']?.toString() ?? 'Unknown')),
    ]);
  }
}

class _MetricCard extends StatelessWidget {
  const _MetricCard({required this.label, required this.value, required this.icon});
  final String label;
  final String value;
  final IconData icon;
  @override
  Widget build(BuildContext context) => Card(child: Padding(
    padding: const EdgeInsets.all(14),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Icon(icon, color: Theme.of(context).colorScheme.primary),
      const SizedBox(height: 12),
      Text(value, style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w800)),
      Text(label, style: Theme.of(context).textTheme.bodyMedium),
    ]),
  ));
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.title, required this.message});
  final String title;
  final String message;
  @override
  Widget build(BuildContext context) => Center(child: Padding(
    padding: const EdgeInsets.all(28),
    child: Column(mainAxisSize: MainAxisSize.min, children: [
      const Icon(Icons.inbox_outlined, size: 42),
      const SizedBox(height: 12),
      Text(title, style: Theme.of(context).textTheme.titleLarge, textAlign: TextAlign.center),
      const SizedBox(height: 8),
      Text(message, textAlign: TextAlign.center),
    ]),
  ));
}

class _LoadError extends StatelessWidget {
  const _LoadError({required this.onRetry});
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
    const Text('Could not load your workspace'),
    const SizedBox(height: 8),
    FilledButton(onPressed: onRetry, child: const Text('Retry')),
  ]));
}
