import { WINDOWS_HELPER_SOURCE } from '../src/workspace/windows-helper-source.js';
import {
  createWindowsHelper,
  encoded,
  type WindowsHelper,
} from '../src/workspace/windows-helper.js';
import { SYSTEM_ROOT } from './fixtures.js';

/**
 * The real Windows helper, with something that happens immediately before one of
 * its steps. Only tests use this. The program's own text is unchanged, except for
 * the empty function that it calls before each step that changes something, and a
 * write that can be made to stop halfway.
 *
 * What happens is done by the helper's own process, which makes no difference to
 * Windows: it decides about sharing for each open file, not for each process.
 */
export type WatchedHelper = WindowsHelper & {
  /** Starts counting the steps again, and does this before step `at`. */
  before(at: number, action: Action): Promise<void>;
  /** The steps since then, and whether the action worked, was refused, or never came. */
  report(): Promise<{ steps: string[]; outcome: 'worked' | 'refused' | 'not reached' }>;
  /**
   * Gives the drive's names another meaning, as any program in the same Windows
   * session can: its letter, its permanent name, and the way around both. Only
   * this process sees it, so the computer isn't affected. `null` ends it.
   */
  redirect(names: Redirection | null): Promise<void>;
  /** Redirects and undoes it again without a pause, until `redirect(null)`. Answers how often. */
  keepRedirecting(names: Redirection): Promise<void>;
  redirections(): Promise<number>;
  /**
   * Has a file in memory, as a program does that opens it with `CreateFileMapping`,
   * and closes the file itself. Until `unmap`, `writeMapped` changes the file without
   * opening it.
   */
  map(file: string, how: 'writable' | 'readable'): Promise<void>;
  writeMapped(text: string): Promise<void>;
  unmap(): Promise<void>;
  /**
   * Keeps changing a stored Language's notes until `stopChanging`, through memory or
   * through a second name that it gives the file. After each change it waits for the
   * next save, and counts what replaced its change without having read it.
   */
  keepChanging(file: string, how: 'mapped' | 'linked'): Promise<void>;
  progress(): Promise<Progress>;
  stopChanging(): Promise<Progress>;
};

export type Progress = { changes: number; answered: number; lost: number };

export type Action =
  | { do: 'nothing' }
  /** Ends the helper as Windows ends a process: nothing is tidied up. */
  | { do: 'end' }
  /** Fails the step, as a full drive does. */
  | { do: 'fail' }
  /** Lets the next write stop halfway, and fail. */
  | { do: 'fail-halfway' }
  | { do: 'write'; file: string; text: string }
  | { do: 'replace'; file: string; text: string }
  /** Moves away whatever has the name, and then writes its own file there. */
  | { do: 'take'; file: string; text: string }
  | { do: 'delete'; file: string }
  /** Gives the file a second name. With `text`, it also writes through that one. */
  | { do: 'link'; file: string; to: string }
  | { do: 'link'; file: string; to: string; text: string }
  | ({ do: 'redirect' } & Redirection);

/** A path on the drive, and a folder that stands in for the whole drive. */
export type Redirection = { of: string; to: string };

/**
 * With `changes`, a helper that does something else instead, so that a test can show
 * that it would notice. Each is a piece of the program, and what takes its place.
 */
export function createWatchedHelper(
  changes: readonly (readonly [string, string])[] = [],
): WatchedHelper {
  const source = changes.reduce(
    (text, [from, to]) => replaced(text, from, to),
    WINDOWS_HELPER_SOURCE.replaceAll('\r\n', '\n'),
  );
  const helper = createWindowsHelper(SYSTEM_ROOT, watched(source));
  const ask = async (...request: string[]) => (await helper.connect()).ask('test', ...request);
  const progress = async (): Promise<Progress> => {
    const [changes = 0, answered = 0, lost = 0] = (await ask('progress')).map(Number);
    return { changes, answered, lost };
  };
  return {
    ...helper,
    async before(at, action) {
      const { do: what, ...given } = action;
      await ask('before', String(at), what, ...Object.values(given).map(encoded));
    },
    async report() {
      const [outcome = '', ...steps] = await ask('report');
      return {
        outcome: outcome.replace('-', ' ') as 'worked',
        steps: steps.map((step) => Buffer.from(step, 'base64').toString('utf8')),
      };
    },
    async redirect(names) {
      if (names) await ask('redirect', encoded(names.of), encoded(names.to));
      else await ask('restore');
    },
    async keepRedirecting({ of, to }) {
      await ask('keep-redirecting', encoded(of), encoded(to));
    },
    async redirections() {
      return Number((await ask('redirections'))[0]);
    },
    async map(file, how) {
      await ask('map', encoded(file), how);
    },
    async writeMapped(text) {
      await ask('write-mapped', encoded(text));
    },
    async unmap() {
      await ask('unmap');
    },
    async keepChanging(file, how) {
      await ask('keep-changing', encoded(file), how);
    },
    progress,
    async stopChanging() {
      await ask('stop-changing');
      return progress();
    },
  };
}

function replaced(text: string, from: string, to: string): string {
  if (text.split(from).length !== 2) throw new Error(`The helper has no single "${from}".`);
  return text.replace(from, () => to);
}

function watched(source: string): string {
  const hooked = replaced(source, 'Before = step => { };', 'Before = Test.Step;');
  const interrupted = replaced(
    hooked,
    'if (!WriteFile(file, bytes, bytes.Length, out done, IntPtr.Zero)) throw Failed("writing");',
    'if (!WriteFile(file, bytes, Test.LengthOf(bytes), out done, IntPtr.Zero)) throw Failed("writing");',
  );
  const asked = replaced(
    interrupted,
    'default: throw new ArgumentException',
    'case "test": return Test.Answer(asked); default: throw new ArgumentException',
  );
  return `${asked}\n${TEST_SOURCE}`;
}

const TEST_SOURCE = String.raw`
namespace Sayva {
  static class Test {
    static int at = -1, step;
    static string[] action = { "nothing" };
    static string outcome = "not-reached";
    static bool halfway;
    static readonly List<string> steps = new List<string>();

    static string Text(string sent) { return Encoding.UTF8.GetString(Convert.FromBase64String(sent)); }

    public static string Answer(string[] asked) {
      switch (asked[1]) {
        case "before":
          at = Int32.Parse(asked[2]); step = 0; steps.Clear(); outcome = "not-reached"; halfway = false;
          action = new string[asked.Length - 3];
          for (int i = 0; i < action.Length; i++) action[i] = i == 0 ? asked[3] : Text(asked[i + 3]);
          return "";
        case "report":
          string report = outcome;
          foreach (string each in steps) report += " " + Convert.ToBase64String(Encoding.UTF8.GetBytes(each));
          return report;
        case "redirect": Names.Redirect(Text(asked[2]), Text(asked[3])); return "";
        case "restore": Names.StopAndRestore(); return "";
        case "keep-redirecting": Names.KeepRedirecting(Text(asked[2]), Text(asked[3])); return "";
        case "redirections": return Names.Count.ToString();
        case "map": Others.Mapped = Others.Map(Text(asked[2]), asked[3] == "writable"); return "";
        case "write-mapped": Others.Write(Others.Mapped, 0, Text(asked[2])); return "";
        case "unmap": Others.Unmap(Others.Mapped); return "";
        case "keep-changing": Others.KeepChanging(Text(asked[2]), asked[3] == "mapped"); return "";
        case "progress": return Others.Changes + " " + Others.Answered + " " + Others.Lost;
        case "stop-changing": Others.Stop(); return "";
        default: throw new ArgumentException(asked[1]);
      }
    }

    /** How much of the next write is done. The rest fails, as it does for a full drive. */
    public static int LengthOf(byte[] bytes) {
      if (!halfway) return bytes.Length;
      halfway = false;
      return bytes.Length / 2;
    }

    public static void Step(string name) {
      steps.Add(name);
      if (step++ != at) return;
      if (action[0] == "end") Process.GetCurrentProcess().Kill();
      if (action[0] == "end") Thread.Sleep(-1);
      if (action[0] == "fail") { outcome = "worked"; throw new IOException("The drive is full."); }
      if (action[0] == "fail-halfway") { outcome = "worked"; halfway = true; return; }
      try {
        switch (action[0]) {
          case "write": File.WriteAllText(action[1], action[2]); break;
          case "replace": File.WriteAllText(action[1] + ".theirs", action[2]); ReplaceFile(action[1] + ".theirs", action[1]); break;
          case "take": MoveFileExW(action[1], action[1] + ".theirs", 1); File.WriteAllText(action[1], action[2]); break;
          case "delete": File.Delete(action[1]); break;
          case "link":
            // The name itself always works. What counts is what can be done with it.
            if (!Others.Link(action[1], action[2])) { outcome = "not-reached"; return; }
            if (action.Length > 3) File.WriteAllText(action[2], action[3]);
            break;
          case "redirect": Names.Redirect(action[1], action[2]); break;
        }
        outcome = "worked";
      } catch (Exception) { outcome = "refused"; }
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool MoveFileExW(string from, string to, uint flags);
    static void ReplaceFile(string from, string to) { if (!MoveFileExW(from, to, 1)) throw new IOException(); }
  }

  /** What any other program may do with a file that it can reach. */
  static class Others {
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateFileMappingW(SafeFileHandle file, IntPtr security, uint protection, uint high, uint low, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr MapViewOfFile(IntPtr mapping, uint access, uint high, uint low, UIntPtr length);
    [DllImport("kernel32.dll")] static extern bool UnmapViewOfFile(IntPtr view);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateHardLinkW(string name, string existing, IntPtr security);

    public static IntPtr Mapped;
    public static volatile int Changes, Answered, Lost;
    static Thread changing; static volatile bool stop;
    /**
     * From one save to the next, in milliseconds: the longest wait lately. It only
     * doubles at a time, or one moment in which the computer stalls would make all the
     * pauses after it as long.
     */
    static double cycle;

    static FileStream Open(string file, bool writable) {
      return new FileStream(file, FileMode.Open, writable ? FileAccess.ReadWrite : FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
    }

    static IntPtr Map(FileStream file, bool writable) {
      IntPtr mapping = CreateFileMappingW(file.SafeFileHandle, IntPtr.Zero, writable ? 4u : 2u, 0, 0, null);
      if (mapping == IntPtr.Zero) throw new Win32Exception();
      IntPtr view = MapViewOfFile(mapping, writable ? 2u : 4u, 0, 0, UIntPtr.Zero);
      CloseHandle(mapping);
      if (view == IntPtr.Zero) throw new Win32Exception();
      return view;
    }

    public static IntPtr Map(string file, bool writable) { using (var open = Open(file, writable)) return Map(open, writable); }
    public static void Unmap(IntPtr view) { UnmapViewOfFile(view); }
    public static void Write(IntPtr view, int at, string text) {
      var bytes = Encoding.UTF8.GetBytes(text);
      Marshal.Copy(bytes, 0, new IntPtr(view.ToInt64() + at), bytes.Length);
    }

    public static bool Link(string file, string to) { return CreateHardLinkW(to, file, IntPtr.Zero); }

    const string Notes = "\"notes\": \"";
    static string Read(FileStream file) {
      var bytes = new byte[file.Length]; file.Position = 0;
      int length = file.Read(bytes, 0, bytes.Length);
      return Encoding.UTF8.GetString(bytes, 0, length);
    }
    /** Where the notes are, in bytes, and how many there are. */
    static int[] Find(string text) {
      int from = text.IndexOf(Notes); if (from < 0) return null;
      from += Notes.Length;
      int to = text.IndexOf('"', from); if (to < 0) return null;
      return new[] { Encoding.UTF8.GetByteCount(text.Substring(0, from)), to - from };
    }
    static string NotesOf(string file) {
      try {
        using (var open = Open(file, false)) {
          string text = Read(open); int from = text.IndexOf(Notes); if (from < 0) return null;
          from += Notes.Length; int to = text.IndexOf('"', from);
          return to < 0 ? null : text.Substring(from, to - from).TrimEnd();
        }
      } catch (IOException) { return null; } catch (UnauthorizedAccessException) { return null; }
    }

    public static void KeepChanging(string file, bool mapped) {
      stop = false; Changes = 0; Answered = 0; Lost = 0; cycle = 0;
      changing = new Thread(() => { while (!stop) {
        string mine = "theirs " + Changes;
        // Always changing right after a save would never meet one. So it comes at every
        // moment of it, however long a save takes on this computer.
        var pause = Stopwatch.StartNew();
        while (pause.Elapsed.TotalMilliseconds < cycle * (Changes * 7 % 30) / 30) Thread.SpinWait(100);
        // Refused while Studio has the file, it tries again at once.
        bool changed = false;
        while (!stop && !changed) changed = Change(file, mine, mapped);
        if (changed) { Changes++; Watch(file, mine); }
      } });
      changing.IsBackground = true; changing.Start();
    }

    static bool Change(string file, string mine, bool mapped) {
      try { return mapped ? ChangeMapped(file, mine) : ChangeLinked(file, mine); }
      catch (IOException) { return false; } catch (UnauthorizedAccessException) { return false; } catch (Win32Exception) { return false; }
    }

    /** The file is closed before anything is written: only the memory is left. */
    static bool ChangeMapped(string file, string mine) {
      IntPtr view; int[] notes;
      using (var open = Open(file, true)) {
        notes = Find(Read(open)); if (notes == null) return false;
        view = Map(open, true);
      }
      try {
        Thread.SpinWait(20000);
        Write(view, notes[0], mine.PadRight(notes[1]));
        Thread.SpinWait(20000);
      } finally { Unmap(view); }
      return true;
    }

    /** Through a name outside the workspace's folders, which goes away again. */
    static bool ChangeLinked(string file, string mine) {
      string other = Path.Combine(Path.GetTempPath(), "sayva-link-" + Process.GetCurrentProcess().Id);
      if (!Link(file, other)) return false;
      try {
        using (var open = Open(other, true)) {
          var notes = Find(Read(open)); if (notes == null) return false;
          var bytes = Encoding.UTF8.GetBytes(mine.PadRight(notes[1]));
          open.Position = notes[0]; open.Write(bytes, 0, bytes.Length);
        }
      } finally { while (File.Exists(other)) try { File.Delete(other); } catch (IOException) { } }
      return true;
    }

    static void Watch(string file, string mine) {
      var since = Stopwatch.StartNew();
      string next;
      // With a pause, because Studio can't save while the file is open here.
      while ((next = NotesOf(file)) == null || next == mine) { if (stop) return; Thread.Sleep(1); }
      double waited = since.Elapsed.TotalMilliseconds;
      cycle = cycle == 0 ? waited : Math.Max(cycle * 0.9, Math.Min(waited, cycle * 2));
      // Each save names the last change of ours that Studio had read, however many saves ago.
      if (!next.EndsWith(", after " + mine)) Lost++;
      Answered++;
    }

    public static void Stop() { stop = true; if (changing != null) changing.Join(); changing = null; }
  }

  /** This process's own table of drive names, which Windows looks in before the computer's. */
  static class Names {
    [StructLayout(LayoutKind.Sequential)] struct Name { public ushort Length, Room; public IntPtr Text; }
    [StructLayout(LayoutKind.Sequential)] struct Target { public int Length; public IntPtr Inside, Name; public uint Attributes; public IntPtr Security, Quality; }
    [DllImport("ntdll.dll")] static extern uint NtCreateDirectoryObject(out IntPtr table, uint access, ref Target target);
    [DllImport("ntdll.dll")] static extern uint NtCreateSymbolicLinkObject(out IntPtr link, uint access, ref Target target, ref Name to);
    [DllImport("ntdll.dll")] static extern uint NtSetInformationProcess(IntPtr process, int kind, ref IntPtr table, int length);
    [DllImport("ntdll.dll")] static extern uint NtClose(IntPtr handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateFileW(string path, uint access, uint share, IntPtr security, uint creation, uint flags, IntPtr template);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern uint GetFinalPathNameByHandleW(IntPtr file, StringBuilder path, uint length, uint kind);

    static IntPtr table;
    static List<IntPtr> links = new List<IntPtr>();
    static Thread redirecting; static volatile bool stop;
    public static volatile int Count;

    static Name Of(string text) { return new Name { Length = (ushort)(text.Length * 2), Room = (ushort)(text.Length * 2 + 2), Text = Marshal.StringToHGlobalUni(text) }; }

    static Target In(IntPtr inside, string name) {
      var target = new Target { Inside = inside, Attributes = 0x40 };
      target.Length = Marshal.SizeOf(typeof(Target));
      if (name != null) { target.Name = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(Name))); Marshal.StructureToPtr(Of(name), target.Name, false); }
      return target;
    }

    static void Check(uint status) { if (status != 0) throw new IOException("0x" + status.ToString("x8")); }

    static string PathOf(string path, uint kind) {
      IntPtr file = CreateFileW(path, 0, 7, IntPtr.Zero, 3, 0x02000000, IntPtr.Zero);
      if (file == new IntPtr(-1)) throw new IOException("opening " + path);
      var text = new StringBuilder(2000);
      GetFinalPathNameByHandleW(file, text, 2000, kind); NtClose(file);
      return text.ToString();
    }

    struct Plan { public string[] Shadowed; public string Device; }

    /** Worked out while the names still mean what they should. */
    static Plan Prepare(string of, string to) {
      if (table == IntPtr.Zero) {
        var own = In(IntPtr.Zero, null);
        Check(NtCreateDirectoryObject(out table, 0xF000F, ref own));
        Check(NtSetInformationProcess(Process.GetCurrentProcess().Handle, 23, ref table, IntPtr.Size));
      }
      string permanent = PathOf(of, 1);
      return new Plan { Shadowed = new[] { of.Substring(0, 2), permanent.Substring(4, permanent.IndexOf('}') - 3), "GLOBALROOT" }, Device = PathOf(to, 2) };
    }

    static void Shadow(Plan plan) {
      foreach (string name in plan.Shadowed) {
        IntPtr link; var at = In(table, name); var to = Of(plan.Device);
        Check(NtCreateSymbolicLinkObject(out link, 0xF0001, ref at, ref to));
        links.Add(link);
      }
      Count++;
    }

    static void Restore() { foreach (IntPtr link in links) NtClose(link); links.Clear(); }

    public static void Redirect(string of, string to) { Restore(); Shadow(Prepare(of, to)); }

    public static void KeepRedirecting(string of, string to) {
      Restore();
      var plan = Prepare(of, to);
      stop = false; Count = 0;
      redirecting = new Thread(() => { while (!stop) { Shadow(plan); Thread.SpinWait(2000); Restore(); Thread.SpinWait(2000); } });
      redirecting.IsBackground = true; redirecting.Start();
    }

    public static void StopAndRestore() { stop = true; if (redirecting != null) redirecting.Join(); redirecting = null; Restore(); }
  }
}
`;
