using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

// The browser starts this and talks to it over stdin/stdout.
// It passes whatever activity it gets on to discord.
class Host
{
    const int Handshake = 0, Frame = 1, Close = 2, Ping = 3, Pong = 4;

    static readonly object sync = new object();
    static Stream discord;
    static bool ready;
    static string activity = "null";

    static void Main()
    {
        string clientId = ReadClientId();
        if (clientId == null)
        {
            Tell("{\"error\":{\"message\":\"No clientId in config.json\"}}");
            return;
        }

        var thread = new Thread(() => RunDiscord(clientId));
        thread.IsBackground = true;
        thread.Start();

        // ends when the browser closes, which also clears the status
        Stream input = Console.OpenStandardInput();
        while (true)
        {
            byte[] head = Read(input, 4);
            if (head == null) return;
            byte[] body = Read(input, BitConverter.ToInt32(head, 0));
            if (body == null) return;

            lock (sync)
            {
                activity = Encoding.UTF8.GetString(body);
                if (ready) SendActivity();
            }
        }
    }

    static string ReadClientId()
    {
        string file = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, @"..\config.json");
        if (!File.Exists(file)) return null;
        Match m = Regex.Match(File.ReadAllText(file), "\"clientId\"\\s*:\\s*\"(\\d+)\"");
        return m.Success ? m.Groups[1].Value : null;
    }

    static void RunDiscord(string clientId)
    {
        while (true)
        {
            try
            {
                using (Stream pipe = OpenPipe())
                {
                    if (pipe != null)
                    {
                        discord = pipe;
                        Write(Handshake, "{\"v\":1,\"client_id\":\"" + clientId + "\"}");
                        Listen(pipe);
                    }
                }
            }
            catch (IOException) { }

            lock (sync) ready = false;
            Thread.Sleep(10000);
        }
    }

    static Stream OpenPipe()
    {
        // discord takes the first free number, so ptb/canary can end up on 1, 2...
        for (int i = 0; i < 10; i++)
        {
            var pipe = new NamedPipeClientStream(".", "discord-ipc-" + i, PipeDirection.InOut, PipeOptions.Asynchronous);
            try
            {
                pipe.Connect(20);
                return pipe;
            }
            catch (Exception)
            {
                pipe.Dispose();
            }
        }
        return null;
    }

    static void Listen(Stream pipe)
    {
        while (true)
        {
            byte[] head = Read(pipe, 8);
            if (head == null) return;
            byte[] body = Read(pipe, BitConverter.ToInt32(head, 4));
            if (body == null) return;

            int op = BitConverter.ToInt32(head, 0);
            string msg = Encoding.UTF8.GetString(body);

            if (op == Ping)
            {
                lock (sync) Write(Pong, msg);
            }
            else if (op == Close)
            {
                Tell("{\"error\":" + msg + "}");
                return;
            }
            else if (msg.Contains("\"evt\":\"READY\""))
            {
                Tell("{\"ready\":true}");
                lock (sync)
                {
                    ready = true;
                    SendActivity();
                }
            }
            else if (msg.Contains("\"evt\":\"ERROR\""))
            {
                Tell("{\"error\":" + msg + "}");
            }
        }
    }

    static void SendActivity()
    {
        int pid = Process.GetCurrentProcess().Id;
        try
        {
            Write(Frame, "{\"cmd\":\"SET_ACTIVITY\",\"args\":{\"pid\":" + pid + ",\"activity\":" + activity + "},\"nonce\":\"" + Guid.NewGuid() + "\"}");
        }
        catch (Exception)
        {
            // discord closed, RunDiscord will reconnect and send it again
            ready = false;
        }
    }

    static void Write(int op, string json)
    {
        byte[] body = Encoding.UTF8.GetBytes(json);
        byte[] packet = new byte[8 + body.Length];
        BitConverter.GetBytes(op).CopyTo(packet, 0);
        BitConverter.GetBytes(body.Length).CopyTo(packet, 4);
        body.CopyTo(packet, 8);
        discord.Write(packet, 0, packet.Length);
        discord.Flush();
    }

    // sends a message back to the extension
    static void Tell(string json)
    {
        byte[] body = Encoding.UTF8.GetBytes(json);
        Stream output = Console.OpenStandardOutput();
        output.Write(BitConverter.GetBytes(body.Length), 0, 4);
        output.Write(body, 0, body.Length);
        output.Flush();
    }

    static byte[] Read(Stream stream, int count)
    {
        byte[] buf = new byte[count];
        int got = 0;
        while (got < count)
        {
            int n = stream.Read(buf, got, count - got);
            if (n == 0) return null;
            got += n;
        }
        return buf;
    }
}
