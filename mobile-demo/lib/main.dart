import 'package:flutter/material.dart';

import 'config/theme.dart';
import 'widgets/pilot/pilot_mission_format.dart';

void main() => runApp(const SosMissionDemo());

class SosMissionDemo extends StatelessWidget {
  const SosMissionDemo({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SOS Mission Demo',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: AppColors.primary),
        scaffoldBackgroundColor: const Color(0xFFF1F5F9),
      ),
      home: const MissionScreen(),
    );
  }
}

const _sampleMission = <String, dynamic>{
  'serviceType': 'aerial_view',
  'priority': 'high',
  'distanceKm': 2.4,
};

const _steps = [
  (status: 'pending', action: 'Accept mission'),
  (status: 'matched', action: 'Start travel'),
  (status: 'en_route', action: 'Start mission'),
  (status: 'in_progress', action: 'Complete mission'),
  (status: 'completed', action: 'Reset demo'),
];

class MissionScreen extends StatefulWidget {
  const MissionScreen({super.key});

  @override
  State<MissionScreen> createState() => _MissionScreenState();
}

class _MissionScreenState extends State<MissionScreen> {
  int _step = 0;

  @override
  Widget build(BuildContext context) {
    final current = _steps[_step];
    final text = Theme.of(context).textTheme;
    final scheme = Theme.of(context).colorScheme;
    final serviceType = PilotMissionFormat.serviceType(
      _sampleMission['serviceType'] as String,
    );
    final priority = _sampleMission['priority'] as String;

    return Scaffold(
      appBar: AppBar(title: const Text('SOS Mission Demo')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Pilot mission', style: text.headlineMedium),
                  const SizedBox(height: 4),
                  const Text('Walk through a simulated aerial survey.'),
                  const SizedBox(height: 16),
                  Card(
                    color: scheme.surface,
                    margin: EdgeInsets.zero,
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(serviceType, style: text.titleLarge),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 12,
                            runSpacing: 8,
                            children: [
                              Text(
                                PilotMissionFormat.priority(priority),
                                style: TextStyle(
                                  color: PilotMissionFormat.priorityColor(
                                    priority,
                                  ),
                                ),
                              ),
                              Text(
                                PilotMissionFormat.distance(_sampleMission)!,
                              ),
                            ],
                          ),
                          const SizedBox(height: 16),
                          Semantics(
                            liveRegion: true,
                            child: SizedBox(
                              width: 136,
                              child: PilotStatusChip(status: current.status),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  Text('Mission timeline', style: text.titleMedium),
                  const SizedBox(height: 8),
                  for (var i = 0; i < _steps.length; i++)
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        i < _step
                            ? Icons.check_circle
                            : i == _step
                            ? Icons.radio_button_checked
                            : Icons.radio_button_unchecked,
                        color: i <= _step ? scheme.primary : scheme.outline,
                      ),
                      title: Text(PilotMissionFormat.status(_steps[i].status)),
                      selected: i == _step,
                    ),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: () => setState(() {
                      _step = (_step + 1) % _steps.length;
                    }),
                    child: Text(current.action),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
