class MandalItem {
  final String mandalId;
  final String officialNameEn;
  final String? officialNameTe;
  final String? headquartersEn;

  const MandalItem({
    required this.mandalId,
    required this.officialNameEn,
    this.officialNameTe,
    this.headquartersEn,
  });

  factory MandalItem.fromJson(Map<String, dynamic> json) {
    return MandalItem(
      mandalId: json['mandal_id'] as String,
      officialNameEn: json['official_name_en'] as String,
      officialNameTe: json['official_name_te'] as String?,
      headquartersEn: json['headquarters_en'] as String?,
    );
  }
}

class InstitutionItem {
  final String institutionId;
  final String officialNameEn;
  final String? officialNameTe;
  final String category;
  final String? subcategory;
  final String mandalId;
  final String? mandalNameEn;
  final String? mandalNameTe;
  final String? villageNameEn;
  final String address;
  final String publicPhone;
  final String officeHours;
  final String? services;
  final double? latitude;
  final double? longitude;
  final String? sourceUrl;
  final String verificationStatus;
  final String? lastVerifiedAt;

  const InstitutionItem({
    required this.institutionId,
    required this.officialNameEn,
    this.officialNameTe,
    required this.category,
    this.subcategory,
    required this.mandalId,
    this.mandalNameEn,
    this.mandalNameTe,
    this.villageNameEn,
    required this.address,
    required this.publicPhone,
    required this.officeHours,
    this.services,
    this.latitude,
    this.longitude,
    this.sourceUrl,
    required this.verificationStatus,
    this.lastVerifiedAt,
  });

  factory InstitutionItem.fromJson(Map<String, dynamic> json) {
    return InstitutionItem(
      institutionId: json['institution_id'] as String,
      officialNameEn: json['official_name_en'] as String,
      officialNameTe: json['official_name_te'] as String?,
      category: json['category'] as String,
      subcategory: json['subcategory'] as String?,
      mandalId: json['mandal_id'] as String,
      mandalNameEn: json['mandal_name_en'] as String?,
      mandalNameTe: json['mandal_name_te'] as String?,
      villageNameEn: json['village_name_en'] as String?,
      address: (json['address'] as String?) ?? 'Not published',
      publicPhone: (json['public_phone'] as String?) ?? 'Not published',
      officeHours: (json['office_hours'] as String?) ?? 'Not yet verified',
      services: json['services'] as String?,
      latitude: (json['latitude'] as num?)?.toDouble(),
      longitude: (json['longitude'] as num?)?.toDouble(),
      sourceUrl: json['source_url'] as String?,
      verificationStatus: (json['verification_status'] as String?) ?? 'unverified',
      lastVerifiedAt: json['last_verified_at'] as String?,
    );
  }
}
