using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace ProjectN.Prototype
{
    /// <summary>플레이 기록을 콘솔과 ProjectN/PlaytestLogs 텍스트 파일에 남긴다.</summary>
    public class SliceLog
    {
        readonly List<string> lines = new List<string>();
        readonly float startTime;
        bool written;

        public SliceLog()
        {
            startTime = Time.time;
            Add("도깨비 내기 슬라이스 1 시작 " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"));
        }

        public void Add(string line)
        {
            string stamped = $"[{Time.time - startTime,6:0.00}] {line}";
            lines.Add(stamped);
            Debug.Log("[WagerSlice] " + stamped);
        }

        public void Write()
        {
            if (written) return;
            written = true;
            try
            {
                string dir = Path.Combine(Directory.GetParent(Application.dataPath).FullName, "PlaytestLogs");
                Directory.CreateDirectory(dir);
                string path = Path.Combine(dir, "WagerSlice_" + DateTime.Now.ToString("yyyyMMdd_HHmmss") + ".txt");
                File.WriteAllLines(path, lines);
                Debug.Log("[WagerSlice] 기록 저장: " + path);
            }
            catch (Exception e)
            {
                Debug.LogWarning("[WagerSlice] 기록 저장 실패: " + e.Message);
            }
        }
    }
}
