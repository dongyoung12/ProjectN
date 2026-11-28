using System.Collections.Generic;

namespace ProjectN.Prototype
{
    /// <summary>보스 공격 한 번(예고 → 착탄 → 회복)에 대한 플레이 기록.</summary>
    public class SliceEncounter
    {
        public int Index;
        public string Wager = "없음";
        public float TeleStartTime;
        public float ImpactOffset = -1f;
        public bool StartedInArea;
        public bool WeakHit;
        public string FirstInput = "-";
        public string Result = "-";
        public string Reward = "-";
        public int StreakBefore;
        public int StreakAfter;
        public string StreakNote = "";
        public readonly List<string> Inputs = new List<string>();

        public string ToLine()
        {
            string inputs = Inputs.Count > 0 ? string.Join(", ", Inputs) : "-";
            string impact = ImpactOffset >= 0f ? $"+{ImpactOffset:0.00}s" : "-";
            string streak = Wager == "수락" ? $" | 연속 {StreakBefore}→{StreakAfter}{(StreakNote.Length > 0 ? " (" + StreakNote + ")" : "")}" : "";
            return $"#{Index} | 내기 {Wager} | 착탄 {impact} | 시작 시 범위 안 {(StartedInArea ? "예" : "아니오")} | 입력 [{inputs}] | 첫 입력 {FirstInput} | 결과 {Result} | 손 명중 {(WeakHit ? "예" : "아니오")} | 보상 {Reward}{streak}";
        }
    }
}
