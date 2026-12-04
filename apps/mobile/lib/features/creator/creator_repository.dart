import 'package:dio/dio.dart';
import '../../core/api_client.dart';

class CreatorRepository {
  CreatorRepository(this._api);

  final ApiClient _api;

  Future<List<Map<String, dynamic>>> posts(String workspaceId) async {
    final response = await _api.dio.get<Map<String, dynamic>>(
      '/api/posts',
      queryParameters: {'workspaceId': workspaceId},
    );
    return _records(response.data?['posts']);
  }

  Future<List<Map<String, dynamic>>> media(String workspaceId) async {
    final response = await _api.dio.get<Map<String, dynamic>>(
      '/api/media',
      queryParameters: {'workspaceId': workspaceId},
    );
    return _records(response.data?['assets']);
  }

  Future<List<Map<String, dynamic>>> channels(String workspaceId) async {
    final response = await _api.dio.get<Map<String, dynamic>>(
      '/api/channels',
      queryParameters: {'workspaceId': workspaceId},
    );
    return _records(response.data?['channels']);
  }

  Future<void> createDraft(String workspaceId, String caption) async {
    await _api.dio.post<Map<String, dynamic>>(
      '/api/posts',
      data: {'workspaceId': workspaceId, 'caption': caption},
    );
  }

  List<Map<String, dynamic>> _records(dynamic value) {
    if (value is! List) return [];
    return value.whereType<Map>().map((item) => Map<String, dynamic>.from(item)).toList();
  }
}
