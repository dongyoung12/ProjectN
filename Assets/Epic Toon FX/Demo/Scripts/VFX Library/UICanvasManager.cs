using UnityEngine;
using System.Collections;
using UnityEngine.UI;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace ETFXPEL
{

public class UICanvasManager : MonoBehaviour {
	public static UICanvasManager GlobalAccess;
	void Awake () {
		GlobalAccess = this;
	}

	public bool MouseOverButton = false;
	public Text PENameText;
	public Text ToolTipText;

	// Use this for initialization
	void Start () {
		if (PENameText != null)
			PENameText.text = ParticleEffectsLibrary.GlobalAccess.GetCurrentPENameString();
	}
	
	// Update is called once per frame
	void Update () {

		// Mouse Click - Check if mouse over button to prevent spawning particle effects while hovering or using UI buttons.
		if (!MouseOverButton) {
			// Left Button Click
			if (WasLeftMouseReleased()) {
				// Spawn Currently Selected Particle System
				SpawnCurrentParticleEffect();
			}
		}

		if (WasKeyReleased(KeyCode.A)) {
			SelectPreviousPE ();
		}
		if (WasKeyReleased(KeyCode.D)) {
			SelectNextPE ();
		}
	}

	// Input System replacement for the legacy UnityEngine.Input calls. The
	// project switched to the new Input System, so reading the old API throws
	// at runtime.
	static bool WasKeyReleased(KeyCode code)
	{
#if ENABLE_INPUT_SYSTEM
		var kb = Keyboard.current;
		if (kb == null) return false;
		switch (code)
		{
			case KeyCode.A: return kb.aKey.wasReleasedThisFrame;
			case KeyCode.D: return kb.dKey.wasReleasedThisFrame;
			default: return false;
		}
#else
		return Input.GetKeyUp(code);
#endif
	}

	static bool WasLeftMouseReleased()
	{
#if ENABLE_INPUT_SYSTEM
		var mouse = Mouse.current;
		return mouse != null && mouse.leftButton.wasReleasedThisFrame;
#else
		return Input.GetMouseButtonUp(0);
#endif
	}

	static Vector2 GetPointerScreenPos()
	{
#if ENABLE_INPUT_SYSTEM
		var mouse = Mouse.current;
		if (mouse != null) return mouse.position.ReadValue();
		var touch = Touchscreen.current;
		if (touch != null) return touch.primaryTouch.position.ReadValue();
		return Vector2.zero;
#else
		return Input.mousePosition;
#endif
	}

	public void UpdateToolTip(ButtonTypes toolTipType) {
		if (ToolTipText != null) {
			if (toolTipType == ButtonTypes.Previous) {
				ToolTipText.text = "Select Previous Particle Effect";
			}
			else if (toolTipType == ButtonTypes.Next) {
				ToolTipText.text = "Select Next Particle Effect";
			}
		}
	}
	public void ClearToolTip() {
		if (ToolTipText != null) {
			ToolTipText.text = "";
		}
	}

	private void SelectPreviousPE() {
		// Previous
		ParticleEffectsLibrary.GlobalAccess.PreviousParticleEffect();
		if (PENameText != null)
			PENameText.text = ParticleEffectsLibrary.GlobalAccess.GetCurrentPENameString();
	}
	private void SelectNextPE() {
		// Next
		ParticleEffectsLibrary.GlobalAccess.NextParticleEffect();
		if (PENameText != null)
			PENameText.text = ParticleEffectsLibrary.GlobalAccess.GetCurrentPENameString();
	}

	private RaycastHit rayHit;
	private void SpawnCurrentParticleEffect() {
		// Spawn Particle Effect
		Ray mouseRay = Camera.main.ScreenPointToRay(GetPointerScreenPos());
		if (Physics.Raycast (mouseRay, out rayHit)) {
			ParticleEffectsLibrary.GlobalAccess.SpawnParticleEffect (rayHit.point);
		}
	}

	/// <summary>
	/// User interfaces the button click.
	/// </summary>
	/// <param name="buttonTypeClicked">Button type clicked.</param>
	public void UIButtonClick(ButtonTypes buttonTypeClicked) {
		switch (buttonTypeClicked) {
		case ButtonTypes.Previous:
			// Select Previous Prefab
			SelectPreviousPE();
			break;
		case ButtonTypes.Next:
			// Select Next Prefab
			SelectNextPE();
			break;
		default:
			// Nothing
			break;
		}
	}
}
}