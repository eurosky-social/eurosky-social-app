import ExpoModulesCore
import UIKit.UIGestureRecognizerSubclass

/// Keeps a drag that starts in it from moving what it sits in: the list around
/// it, the pager, the drawer. What is inside gets its touches as ever.
class OwnTouchesView: ExpoView {
  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    addGestureRecognizer(OwnTouchesRecognizer())
  }
}

/// Recognizes every touch the moment it lands, and uses that for one thing
/// only: to rule out the pans of the views around its own.
class OwnTouchesRecognizer: UIGestureRecognizer {
  private var fingers = Set<UITouch>()

  init() {
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesEnded = false
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    fingers.formUnion(touches)
    state = state == .possible ? .began : .changed
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    state = .changed
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    lift(touches, last: .ended)
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    lift(touches, last: .cancelled)
  }

  override func reset() {
    super.reset()
    fingers.removeAll()
  }

  /// Only pans, and only of the views around this one: taps, React Native's own
  /// touch handling and everything inside are left alone. So is the swipe from
  /// the edge of the screen that goes back.
  override func canPrevent(_ other: UIGestureRecognizer) -> Bool {
    guard other is UIPanGestureRecognizer,
      !(other is UIScreenEdgePanGestureRecognizer),
      let view = self.view,
      let around = other.view
    else {
      return false
    }
    return around !== view && view.isDescendant(of: around)
  }

  override func canBePrevented(by other: UIGestureRecognizer) -> Bool {
    return false
  }

  private func lift(_ touches: Set<UITouch>, last: UIGestureRecognizer.State) {
    fingers.subtract(touches)
    state = fingers.isEmpty ? last : .changed
  }
}
