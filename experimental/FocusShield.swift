// iOS 16+ prototype. Include in both targets. Define MONITOR_EXTENSION
// only in the Device Activity Monitor extension target.
import DeviceActivity
import FamilyControls
import ManagedSettings
import Foundation

private let activity = DeviceActivityName("FocusLock")
private let store = ManagedSettingsStore(named: .init("FocusLock"))

#if MONITOR_EXTENSION
final class FocusMonitor: DeviceActivityMonitor {
    override func intervalDidEnd(for name: DeviceActivityName) {
        super.intervalDidEnd(for: name)
        if name == activity { store.clearAllSettings() }
    }
}
#else
@MainActor
enum FocusShield {
    enum Failure: Error { case invalidSelectionOrDuration }

    // Call from a visible consent screen after reviewing the exact app selection.
    static func start(_ selection: FamilyActivitySelection, until end: Date) async throws {
        try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
        let now = Date()
        let seconds = end.timeIntervalSince(now)
        guard (901...14400).contains(seconds),
              (1...6).contains(selection.applicationTokens.count),
              selection.categoryTokens.isEmpty, selection.webDomainTokens.isEmpty
        else { throw Failure.invalidSelectionOrDuration }
        let parts: Set<Calendar.Component> = [.year,.month,.day,.hour,.minute,.second]
        let schedule = DeviceActivitySchedule(
            intervalStart: Calendar.current.dateComponents(parts, from: now),
            intervalEnd: Calendar.current.dateComponents(parts, from: end),
            repeats: false)
        leave()
        try DeviceActivityCenter().startMonitoring(activity, during: schedule)
        store.shield.applications = selection.applicationTokens
    }

    static func leave() {
        store.clearAllSettings()
        DeviceActivityCenter().stopMonitoring([activity])
    }
}
#endif
