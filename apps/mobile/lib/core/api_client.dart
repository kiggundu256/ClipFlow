import 'package:dio/dio.dart';
import 'session_store.dart';

class ApiClient {
  ApiClient(this.sessionStore)
      : dio = Dio(BaseOptions(
          baseUrl: const String.fromEnvironment(
            'CLIPFLOW_API_URL',
            defaultValue: 'http://10.0.2.2:3000',
          ),
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 20),
          sendTimeout: const Duration(seconds: 30),
          headers: const {'Accept': 'application/json'},
        )) {
    dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        final token = await sessionStore.readToken();
        if (token != null && token.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        handler.next(options);
      },
    ));
  }

  final SessionStore sessionStore;
  final Dio dio;
}
