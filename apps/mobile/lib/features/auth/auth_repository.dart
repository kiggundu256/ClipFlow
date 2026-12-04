import 'package:dio/dio.dart';
import '../../core/api_client.dart';
import '../../core/session_store.dart';

class AuthRepository {
  AuthRepository(this._api, this._sessions);

  final ApiClient _api;
  ApiClient get apiClient => _api;
  final SessionStore _sessions;

  Future<void> login({required String email, required String password}) async {
    final response = await _api.dio.post<Map<String, dynamic>>(
      '/api/auth/login',
      data: {'email': email.trim(), 'password': password},
    );
    await _saveSession(response.data);
  }

  Future<void> register({
    required String name,
    required String email,
    required String password,
  }) async {
    final response = await _api.dio.post<Map<String, dynamic>>(
      '/api/auth/register',
      data: {'name': name.trim(), 'email': email.trim(), 'password': password},
    );
    await _saveSession(response.data);
  }

  Future<Map<String, dynamic>> currentUser() async {
    final response =
        await _api.dio.get<Map<String, dynamic>>('/api/auth/me');
    return response.data ?? <String, dynamic>{};
  }

  Future<void> logout() async {
    try {
      await _api.dio.post('/api/auth/logout');
    } on DioException {
      // Local revocation is still required if the network is unavailable.
    } finally {
      await _sessions.clear();
    }
  }

  Future<void> _saveSession(Map<String, dynamic>? data) async {
    final token = data?['accessToken'];
    if (token is! String || token.isEmpty) {
      throw const FormatException('The server did not return a valid session.');
    }
    await _sessions.saveToken(token);
  }
}
