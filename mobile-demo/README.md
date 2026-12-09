# SOS Mission Demo

Explore a pilot mission using fictional data. Accept the aerial survey, start travel, begin the mission, and mark it complete. Reset the demo to go through the workflow again.

The SOS application's `PilotMissionFormat` and `PilotStatusChip` power the mission labels, formatted distance, and status colors. The demo screen supplies its own sample data and updates the mission locally. It needs no account, service credentials, or device permissions.

Run it with Flutter 3.38 or later and Chrome.

```sh
flutter pub get
flutter run -d chrome
```

Run `flutter analyze` and `flutter test` to check the app.
