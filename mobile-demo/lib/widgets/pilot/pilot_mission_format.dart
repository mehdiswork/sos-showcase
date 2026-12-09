import 'package:flutter/material.dart';
import '../../config/theme.dart';

/// Shared label/colour helpers for pilot mission lists and mission screens.
/// They only format fields the API returns; absent values stay absent.
class PilotMissionFormat {
  PilotMissionFormat._();

  static String serviceType(String raw) {
    switch (raw.toLowerCase()) {
      case 'sos_check':
        return 'SOS Check';
      case 'aerial_view':
        return 'Aerial View';
      case 'damage_assessment':
        return 'Damage Assessment';
      case 'medicine_delivery':
        return 'Medicine Delivery';
      case 'road_passability':
        return 'Road Check';
      case 'flood_level':
        return 'Flood Level';
      case 'search_locate':
        return 'Search & Locate';
      default:
        if (raw.isEmpty) return 'Mission';
        return raw
            .split('_')
            .where((w) => w.isNotEmpty)
            .map((w) => '${w[0].toUpperCase()}${w.substring(1)}')
            .join(' ');
    }
  }

  /// Always suffixed ("Low Priority"), matching the Figma cards.
  static String priority(String raw) {
    final p = raw.toLowerCase();
    if (p.isEmpty) return 'Priority';
    return '${p[0].toUpperCase()}${p.substring(1)} Priority';
  }

  static Color priorityColor(String raw) {
    switch (raw.toLowerCase()) {
      case 'critical':
        return AppColors.critical;
      case 'high':
        return AppColors.high;
      case 'medium':
        return AppColors.primary;
      default:
        return AppColors.textHint;
    }
  }

  static String status(String raw) {
    switch (raw.toLowerCase()) {
      case 'pending':
        return 'Pending';
      case 'matched':
        return 'Accepted';
      case 'en_route':
        return 'En-Route';
      case 'in_progress':
        return 'In Progress';
      case 'completed':
      case 'delivered':
        return 'Complete';
      case 'cancelled':
        return 'Cancelled';
      default:
        return raw.isEmpty
            ? 'Unknown'
            : '${raw[0].toUpperCase()}${raw.substring(1).replaceAll('_', ' ')}';
    }
  }

  static Color statusColor(String raw) {
    switch (raw.toLowerCase()) {
      case 'pending':
        return AppColors.warning;
      case 'matched':
      case 'en_route':
      case 'in_progress':
        return AppColors.primary;
      case 'completed':
      case 'delivered':
        return AppColors.success;
      case 'cancelled':
        return AppColors.error;
      default:
        return AppColors.textHint;
    }
  }

  static String address(Map<String, dynamic> mission) {
    final top = mission['address']?.toString().trim() ?? '';
    if (top.isNotEmpty) return top;
    final location = mission['location'];
    if (location is Map) {
      final nested = location['address']?.toString().trim() ?? '';
      if (nested.isNotEmpty) return nested;
    }
    return '';
  }

  static String requesterName(Map<String, dynamic> mission) {
    final requester = mission['requester'];
    if (requester is! Map) return '';
    return '${requester['firstName'] ?? ''} ${requester['lastName'] ?? ''}'
        .trim();
  }

  static String timeAgo(String? iso) {
    if (iso == null) return 'Just now';
    try {
      final diff = DateTime.now().difference(DateTime.parse(iso));
      if (diff.inMinutes < 1) return 'Just now';
      if (diff.inMinutes < 60) return '${diff.inMinutes} min ago';
      if (diff.inHours < 24) return '${diff.inHours}h ago';
      return '${diff.inDays}d ago';
    } catch (_) {
      return 'Recently';
    }
  }

  /// Null when the API did not send a distance.
  static String? distance(Map<String, dynamic> mission) {
    final d = mission['distanceKm'] ?? mission['distance'];
    if (d is! num) return null;
    final km = d.toDouble();
    return km < 1 ? '${(km * 1000).round()} m' : '${km.toStringAsFixed(1)} km';
  }

  /// Mission coordinates as (lat, lng), or null when missing / unset (0,0).
  static (double, double)? coordinates(Map<String, dynamic> mission) {
    final location = mission['location'];
    if (location is! Map) return null;
    final coords = location['coordinates'];
    if (coords is! List || coords.length < 2) return null;
    final lng = coords[0], lat = coords[1];
    if (lng is! num || lat is! num) return null;
    if (lng == 0 && lat == 0) return null;
    return (lat.toDouble(), lng.toDouble());
  }
}

/// Rounded status pill used on mission cards ("Pending", "En-Route", ...).
class PilotStatusChip extends StatelessWidget {
  const PilotStatusChip({super.key, required this.status});
  final String status;

  @override
  Widget build(BuildContext context) {
    final color = PilotMissionFormat.statusColor(status);
    return Container(
      constraints: const BoxConstraints(minHeight: 24),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        PilotMissionFormat.status(status),
        style: TextStyle(fontSize: 14, color: color),
      ),
    );
  }
}
