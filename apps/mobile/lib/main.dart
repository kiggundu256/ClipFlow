import 'package:flutter/material.dart';
import 'core/api_client.dart';
import 'core/session_store.dart';
import 'features/auth/auth_repository.dart';
import 'features/auth/auth_screen.dart';
import 'features/home/home_shell.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ClipFlowApp());
}

class ClipFlowApp extends StatefulWidget {
  const ClipFlowApp({super.key});

  @override
  State<ClipFlowApp> createState() => _ClipFlowAppState();
}

class _ClipFlowAppState extends State<ClipFlowApp> {
  late final SessionStore _sessions;
  late final AuthRepository _auth;
  bool _checkingSession = true;
  bool _authenticated = false;

  @override
  void initState() {
    super.initState();
    _sessions = SessionStore();
    _auth = AuthRepository(ApiClient(_sessions), _sessions);
    _restoreSession();
  }

  Future<void> _restoreSession() async {
    final token = await _sessions.readToken();
    if (token != null && token.isNotEmpty) {
      try {
        await _auth.currentUser();
        _authenticated = true;
      } catch (_) {
        await _sessions.clear();
      }
    }
    if (mounted) setState(() => _checkingSession = false);
  }

  void _authenticatedNow() => setState(() => _authenticated = true);
  void _signedOut() => setState(() => _authenticated = false);

  @override
  Widget build(BuildContext context) {
    const seed = Color(0xFF5968F2);
    return MaterialApp(
      title: 'ClipFlow',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: seed),
        useMaterial3: true,
        scaffoldBackgroundColor: const Color(0xFFF7F8FC),
        inputDecorationTheme: const InputDecorationTheme(
          filled: true,
          fillColor: Colors.white,
        ),
      ),
      home: _checkingSession
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : _authenticated
              ? HomeShell(repository: _auth, onSignedOut: _signedOut)
              : AuthScreen(repository: _auth, onAuthenticated: _authenticatedNow),
    );
  }
}
