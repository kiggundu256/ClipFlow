import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:clipflow_mobile/features/auth/auth_screen.dart';
import 'package:clipflow_mobile/features/auth/auth_repository.dart';
import 'package:clipflow_mobile/core/api_client.dart';
import 'package:clipflow_mobile/core/session_store.dart';

void main() {
  testWidgets('authentication screen exposes email and password fields',
      (tester) async {
    final sessions = SessionStore();
    final repository = AuthRepository(ApiClient(sessions), sessions);
    await tester.pumpWidget(MaterialApp(
      home: AuthScreen(repository: repository, onAuthenticated: () {}),
    ));
    expect(find.byKey(const Key('email-field')), findsOneWidget);
    expect(find.byKey(const Key('password-field')), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);
  });
}
