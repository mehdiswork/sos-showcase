import 'package:flutter_test/flutter_test.dart';
import 'package:sos_mobile_demo/main.dart';
import 'package:sos_mobile_demo/widgets/pilot/pilot_mission_format.dart';

void main() {
  testWidgets('formats the sample mission and advances through its lifecycle', (
    tester,
  ) async {
    await tester.pumpWidget(const SosMissionDemo());

    expect(find.text('Aerial View'), findsOneWidget);
    expect(find.text('High Priority'), findsOneWidget);
    expect(find.text('2.4 km'), findsOneWidget);

    final currentStatus = find.byType(PilotStatusChip);
    String currentCode() =>
        tester.widget<PilotStatusChip>(currentStatus).status;

    expect(currentCode(), 'pending');
    for (final (action, status) in [
      ('Accept mission', 'matched'),
      ('Start travel', 'en_route'),
      ('Start mission', 'in_progress'),
      ('Complete mission', 'completed'),
      ('Reset demo', 'pending'),
    ]) {
      final button = find.text(action);
      await tester.ensureVisible(button);
      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(currentCode(), status);
    }
  });
}
