import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../models/directory_models.dart';

class DirectoryApi {
  static const String _baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:4000/api/v1',
  );
  static const String _cacheKey = 'asr_mobile_sync_bundle_v1';

  Future<Map<String, dynamic>> fetchSyncBundle() async {
    final prefs = await SharedPreferences.getInstance();
    try {
      final response = await http
          .get(Uri.parse('$_baseUrl/sync'))
          .timeout(const Duration(seconds: 8));
      if (response.statusCode == 200) {
        await prefs.setString(_cacheKey, response.body);
        return jsonDecode(response.body) as Map<String, dynamic>;
      }
    } catch (_) {
      // Fall back to offline snapshot
    }

    final cached = prefs.getString(_cacheKey);
    if (cached != null) {
      return jsonDecode(cached) as Map<String, dynamic>;
    }
    throw Exception('Unable to connect and no offline cache available.');
  }

  List<MandalItem> parseMandals(Map<String, dynamic> bundle) {
    final list = (bundle['mandals'] as List<dynamic>? ?? []);
    return list.map((e) => MandalItem.fromJson(e as Map<String, dynamic>)).toList();
  }

  List<InstitutionItem> parseInstitutions(Map<String, dynamic> bundle) {
    final list = (bundle['institutions'] as List<dynamic>? ?? []);
    return list.map((e) => InstitutionItem.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> submitCorrection({
    required String institutionId,
    required String fieldName,
    required String suggestedValue,
    String? evidenceNote,
  }) async {
    final response = await http.post(
      Uri.parse('$_baseUrl/corrections'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'institution_id': institutionId,
        'field_name': fieldName,
        'suggested_value': suggestedValue,
        'evidence_note': evidenceNote,
      }),
    );
    if (response.statusCode >= 400) {
      final err = jsonDecode(response.body) as Map<String, dynamic>;
      throw Exception(err['error'] ?? 'Failed to submit correction');
    }
  }
}
