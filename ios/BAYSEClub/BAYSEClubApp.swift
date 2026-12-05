import HealthKit
import SwiftUI

@main
struct BAYSEClubApp: App {
    var body: some Scene {
        WindowGroup { PilatesHistoryView() }
    }
}

struct PilatesHistoryView: View {
    private let healthStore = HKHealthStore()
    @State private var workouts: [HKWorkout] = []
    @State private var loaded = false
    @State private var busy = false
    @State private var unavailable = false

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Link("Open The BAYSE Club", destination: URL(string: "https://www.thebayseclub.com/today")!)
                }
                Section("Apple Health Pilates") {
                    if HKHealthStore.isHealthDataAvailable() {
                        Button(loaded ? "Refresh Pilates workouts" : "Connect Apple Health") {
                            Task { await loadWorkouts(requestAccess: !loaded) }
                        }
                        .disabled(busy)
                        if busy { ProgressView() }
                        if unavailable {
                            Text("Apple Health couldn’t load. Check your settings and try again.")
                        } else if loaded && workouts.isEmpty {
                            Text("No Pilates workouts are visible from the past 30 days.")
                        }
                        ForEach(workouts, id: \.uuid) { workout in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(workout.startDate, format: .dateTime.day().month().year().hour().minute())
                                Text("\(Int(workout.duration / 60)) min")
                                    .foregroundStyle(.secondary)
                            }
                        }
                    } else {
                        Text("Apple Health is unavailable on this device.")
                    }
                } footer: {
                    Text("Workouts stay on this iPhone. You can change access in the Health app.")
                }
            }
            .navigationTitle("BAYSE Club")
        }
    }

    @MainActor
    private func loadWorkouts(requestAccess: Bool) async {
        busy = true
        unavailable = false
        defer { busy = false }
        do {
            let type = HKObjectType.workoutType()
            if requestAccess {
                try await healthStore.requestAuthorization(toShare: [], read: [type])
            }
            let start = Calendar.current.date(byAdding: .day, value: -30, to: Date()) ?? Date()
            let filters = NSCompoundPredicate(andPredicateWithSubpredicates: [
                HKQuery.predicateForWorkouts(with: .pilates),
                HKQuery.predicateForSamples(withStart: start, end: nil, options: .strictStartDate)
            ])
            let query = HKSampleQueryDescriptor(
                predicates: [.workout(filters)],
                sortDescriptors: [SortDescriptor(\HKWorkout.startDate, order: .reverse)],
                limit: 100
            )
            workouts = try await query.result(for: healthStore)
            loaded = true
        } catch {
            workouts = []
            unavailable = true
        }
    }
}
