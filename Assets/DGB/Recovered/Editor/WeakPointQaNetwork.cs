using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Text;
using UnityEngine;

namespace ProjectN.Resources.Editor
{
    internal sealed class WeakPointQaNetwork : IDisposable
    {
        [Serializable]
        internal sealed class Command
        {
            public int sequence;
            public int action;
            public Vector3 direction;
        }

        [Serializable]
        internal sealed class Snapshot
        {
            public int frame;
            public int acknowledged;
            public int bossHp;
            public int weakHp;
            public float walkTime;
            public Vector3 bossPosition;
            public Quaternion bossRotation;
            public Vector3 bodyPosition;
            public Vector3 clubStart;
            public Vector3 clubEnd;
            public bool paused;
            public bool shotActive;
            public Vector3 shotPosition;
            public float areaTime;
            public Vector3 areaDirection;
            public float impactTime;
            public Vector3 impactPosition;
            public string result;
        }

        private readonly UdpClient socket = new UdpClient(new IPEndPoint(IPAddress.Loopback, 0));
        private readonly IPEndPoint server;
        private readonly Dictionary<IPEndPoint, int> clients = new Dictionary<IPEndPoint, int>();
        private readonly Queue<Command> pending = new Queue<Command>();
        private double nextSend;
        private int sequence;
        private int frame;
        private int lastServerFrame;
        private double lastSnapshotTime = double.NegativeInfinity;

        public WeakPointQaNetwork(int serverPort = 0)
        {
            if (serverPort != 0) server = new IPEndPoint(IPAddress.Loopback, serverPort);
        }

        public bool IsServer => server == null;
        public int Port => ((IPEndPoint)socket.Client.LocalEndPoint).Port;
        public int ClientCount => clients.Count;
        public bool IsConnected(double now) => now - lastSnapshotTime < 2;

        public void Queue(int action, Vector3 direction)
        {
            if (pending.Count >= 16) return;
            pending.Enqueue(new Command { sequence = ++sequence, action = action, direction = direction });
        }

        public void ReadCommands(Action<Command> apply)
        {
            for (int count = 0; count < 64 && socket.Available > 0; count++)
            {
                IPEndPoint sender = null;
                var command = Read<Command>(ref sender);
                if (command == null) continue;
                if (!clients.TryGetValue(sender, out int acknowledged))
                {
                    if (clients.Count >= 2 || command.sequence != 0) continue;
                    clients.Add(sender, 0);
                }
                if (command.sequence != acknowledged + 1) continue;
                apply(command);
                clients[sender] = command.sequence;
            }
        }

        public void Publish(double now, Func<Snapshot> capture)
        {
            if (now < nextSend) return;
            nextSend = now + 1.0 / 30;
            if (clients.Count == 0) return;
            var snapshot = capture();
            snapshot.frame = ++frame;
            foreach (var client in clients)
            {
                snapshot.acknowledged = client.Value;
                Send(snapshot, client.Key);
            }
        }

        public Snapshot Poll(double now)
        {
            Snapshot latest = null;
            for (int count = 0; count < 64 && socket.Available > 0; count++)
            {
                IPEndPoint sender = null;
                var snapshot = Read<Snapshot>(ref sender);
                if (!server.Equals(sender) || snapshot == null || snapshot.frame <= lastServerFrame) continue;
                lastServerFrame = snapshot.frame;
                lastSnapshotTime = now;
                latest = snapshot;
                while (pending.Count > 0 && pending.Peek().sequence <= snapshot.acknowledged)
                    pending.Dequeue();
            }

            if (now >= nextSend)
            {
                nextSend = now + 0.08;
                if (!IsConnected(now))
                    Send(new Command(), server);
                else if (pending.Count > 0)
                    Send(pending.Peek(), server);
            }
            return latest;
        }

        private T Read<T>(ref IPEndPoint sender) where T : class
        {
            try
            {
                var data = socket.Receive(ref sender);
                return data.Length <= 2048 ? JsonUtility.FromJson<T>(Encoding.UTF8.GetString(data)) : null;
            }
            catch (ArgumentException) { return null; }
            catch (SocketException) { return null; }
        }

        private void Send<T>(T packet, IPEndPoint endpoint)
        {
            var bytes = Encoding.UTF8.GetBytes(JsonUtility.ToJson(packet));
            try { socket.Send(bytes, bytes.Length, endpoint); }
            catch (SocketException) { }
        }

        public void Dispose() => socket.Dispose();
    }
}
