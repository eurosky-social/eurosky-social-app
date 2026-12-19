import ExpoModulesCore

public class ExpoBlueskyOwnTouchesViewModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoBlueskyOwnTouchesView")

    View(OwnTouchesView.self) {}
  }
}
