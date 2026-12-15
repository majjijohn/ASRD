import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'models/directory_models.dart';
import 'services/directory_api.dart';

void main() {
  runApp(const AsrDirectoryApp());
}

class AsrDirectoryApp extends StatelessWidget {
  const AsrDirectoryApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'ASR Public Directory',
      theme: ThemeData(
        colorSchemeSeed: const Color(0xFF0F3D5E),
        useMaterial3: true,
      ),
      home: const DirectoryHomePage(),
    );
  }
}

class DirectoryHomePage extends StatefulWidget {
  const DirectoryHomePage({super.key});

  @override
  State<DirectoryHomePage> createState() => _DirectoryHomePageState();
}

class _DirectoryHomePageState extends State<DirectoryHomePage> {
  final DirectoryApi _api = DirectoryApi();
  bool _isTelugu = false;
  bool _loading = true;
  String? _error;

  List<MandalItem> _mandals = [];
  List<InstitutionItem> _institutions = [];
  String _selectedMandalId = '';
  String _searchQuery = '';

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final bundle = await _api.fetchSyncBundle();
      setState(() {
        _mandals = _api.parseMandals(bundle);
        _institutions = _api.parseInstitutions(bundle);
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  String _pick(String en, String? te) {
    if (_isTelugu && te != null && te.trim().isNotEmpty) return te;
    return en;
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _institutions.where((inst) {
      if (_selectedMandalId.isNotEmpty && inst.mandalId != _selectedMandalId) {
        return false;
      }
      if (_searchQuery.trim().isEmpty) return true;
      final q = _searchQuery.trim().toLowerCase();
      return inst.officialNameEn.toLowerCase().contains(q) ||
          (inst.officialNameTe ?? '').toLowerCase().contains(q) ||
          inst.address.toLowerCase().contains(q) ||
          (inst.mandalNameEn ?? '').toLowerCase().contains(q);
    }).toList();

    return Scaffold(
      appBar: AppBar(
        title: Text(_isTelugu ? 'ASR పబ్లిక్ డైరెక్టరీ' : 'ASR Public Directory'),
        actions: [
          TextButton(
            onPressed: () => setState(() => _isTelugu = !_isTelugu),
            child: Text(_isTelugu ? 'English' : 'తెలుగు'),
          ),
          IconButton(onPressed: _loadData, icon: const Icon(Icons.sync)),
        ],
      ),
      body: Column(
        children: [
          Container(
            width: double.infinity,
            color: const Color(0xFFFFF8E6),
            padding: const EdgeInsets.all(8),
            child: Text(
              _isTelugu
                  ? 'ఇది స్వతంత్ర పౌర డైరెక్టరీ — అత్యవసర పరిస్థితుల్లో 112 / 100 / 108 కు కాల్ చేయండి.'
                  : 'Independent civic directory prototype — not an official government publication or emergency system.',
              style: const TextStyle(fontSize: 12),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              children: [
                TextField(
                  decoration: InputDecoration(
                    prefixIcon: const Icon(Icons.search),
                    hintText: _isTelugu ? 'సంస్థ లేదా మండలం శోధించండి...' : 'Search institution or mandal...',
                    border: const OutlineInputBorder(),
                  ),
                  onChanged: (v) => setState(() => _searchQuery = v),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  value: _selectedMandalId,
                  decoration: InputDecoration(
                    labelText: _isTelugu ? 'మండలం' : 'Mandal',
                    border: const OutlineInputBorder(),
                  ),
                  items: [
                    DropdownMenuItem(value: '', child: Text(_isTelugu ? 'అన్ని మండలాలు' : 'All Mandals')),
                    ..._mandals.map(
                      (m) => DropdownMenuItem(
                        value: m.mandalId,
                        child: Text(_pick(m.officialNameEn, m.officialNameTe)),
                      ),
                    ),
                  ],
                  onChanged: (v) => setState(() => _selectedMandalId = v ?? ''),
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? Center(child: Text(_error!))
                    : ListView.builder(
                        itemCount: filtered.length,
                        itemBuilder: (context, index) {
                          final inst = filtered[index];
                          return Card(
                            margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                            child: ListTile(
                              title: Text(_pick(inst.officialNameEn, inst.officialNameTe)),
                              subtitle: Text(
                                '${_pick(inst.mandalNameEn ?? inst.mandalId, inst.mandalNameTe)} • ${inst.address}',
                              ),
                              trailing: Chip(label: Text(inst.verificationStatus)),
                              onTap: () {
                                Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) => InstitutionDetailPage(
                                      institution: inst,
                                      isTelugu: _isTelugu,
                                      api: _api,
                                    ),
                                  ),
                                );
                              },
                            ),
                          );
                        },
                      ),
          ),
        ],
      ),
    );
  }
}

class InstitutionDetailPage extends StatelessWidget {
  final InstitutionItem institution;
  final bool isTelugu;
  final DirectoryApi api;

  const InstitutionDetailPage({
    super.key,
    required this.institution,
    required this.isTelugu,
    required this.api,
  });

  @override
  Widget build(BuildContext context) {
    final name = isTelugu && (institution.officialNameTe?.isNotEmpty ?? false)
        ? institution.officialNameTe!
        : institution.officialNameEn;
    final hasPhone = institution.publicPhone != 'Not published';
    final hasCoords = institution.latitude != null && institution.longitude != null;

    return Scaffold(
      appBar: AppBar(title: Text(name)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(name, style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 8),
          Text('${institution.mandalNameEn ?? institution.mandalId} • ${institution.category}'),
          const Divider(height: 24),
          ListTile(title: const Text('Address'), subtitle: Text(institution.address)),
          ListTile(title: const Text('Public Phone'), subtitle: Text(institution.publicPhone)),
          ListTile(title: const Text('Office Hours'), subtitle: Text(institution.officeHours)),
          ListTile(title: const Text('Verification Status'), subtitle: Text(institution.verificationStatus)),
          ListTile(
            title: const Text('Official Source'),
            subtitle: Text(institution.sourceUrl ?? 'Not published'),
          ),
          const SizedBox(height: 16),
          if (hasPhone)
            ElevatedButton.icon(
              icon: const Icon(Icons.call),
              label: Text('Call ${institution.publicPhone}'),
              onPressed: () => launchUrl(Uri.parse('tel:${institution.publicPhone}')),
            ),
          if (hasCoords)
            ElevatedButton.icon(
              icon: const Icon(Icons.directions),
              label: const Text('Open Map Directions'),
              onPressed: () => launchUrl(
                Uri.parse(
                  'https://www.openstreetmap.org/?mlat=${institution.latitude}&mlon=${institution.longitude}#map=16/${institution.latitude}/${institution.longitude}',
                ),
                mode: LaunchMode.externalApplication,
              ),
            ),
        ],
      ),
    );
  }
}
