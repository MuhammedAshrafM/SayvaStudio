/**
 * The program behind `windows-helper.ts`: C#, for the Windows PowerShell that
 * ships with the system. ADR-006 WL-08, WL-09 and WL-17 hold the rules, and a
 * review of using it at all.
 *
 * A name in Windows can be given another meaning at any moment: a folder can be
 * replaced, a drive letter or a drive's own name can be redirected. What is open
 * can't. So a path is used once, to open the workspace, and what was opened must
 * be the folder that Studio claimed. From there each folder and file is opened
 * by its own name *inside* a folder that is open already, and is changed only
 * through that.
 */
export const WINDOWS_HELPER_SOURCE = String.raw`
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using Microsoft.Win32.SafeHandles;

namespace Sayva {
  /** An answer that Studio has a word for. Anything else that goes wrong is a fault. */
  class Refusal : Exception { public Refusal(string reason) : base(reason) {} }

  /** What an open file or folder is, asked of the open thing and never of a path. */
  [StructLayout(LayoutKind.Sequential)]
  struct Information {
    public uint Attributes;
    public uint CreatedLow, CreatedHigh, ReadLow, ReadHigh, WrittenLow, WrittenHigh;
    public uint Volume, SizeHigh, SizeLow, Names, IndexHigh, IndexLow;
    public bool IsLink { get { return (Attributes & 0x400) != 0; } }
    public bool IsFolder { get { return (Attributes & 0x10) != 0; } }
    public ulong Index { get { return ((ulong)IndexHigh << 32) | IndexLow; } }
    public long Size { get { return ((long)SizeHigh << 32) | SizeLow; } }
  }

  /** The calls to Windows, and nothing that decides anything. */
  static class Windows {
    public const uint List = 1, AddFile = 2, AddFolder = 4, Traverse = 0x20, ReadAttributes = 0x80;
    public const uint Delete = 0x10000, Synchronize = 0x100000, Write = 0x40000000, Read = 0x80000000;
    public const uint ShareNothing = 0, ShareRead = 1, ShareWrite = 2, ShareDelete = 4;
    public const uint Existing = 1, New = 2, ExistingOrNew = 3;
    public const uint Folder = 1, File = 0x40, RemoveWhenClosed = 0x1000;
    const uint OneAtATime = 0x20, NeverFollowLinks = 0x200000, ForBackup = 0x4000;

    [StructLayout(LayoutKind.Sequential)]
    struct Name { public ushort Length, Room; public IntPtr Text; }
    [StructLayout(LayoutKind.Sequential)]
    struct Target { public int Length; public IntPtr Inside, Name; public uint Attributes; public IntPtr Security, Quality; }
    [StructLayout(LayoutKind.Sequential)]
    struct Outcome { public IntPtr Status, Information; }

    [DllImport("ntdll.dll")]
    static extern uint NtCreateFile(out SafeFileHandle file, uint access, ref Target target, out Outcome outcome, IntPtr size, uint attributes, uint share, uint disposition, uint options, IntPtr more, uint moreLength);
    [DllImport("ntdll.dll")]
    static extern uint NtSetInformationFile(SafeFileHandle file, out Outcome outcome, IntPtr value, int length, int kind);
    [DllImport("ntdll.dll")]
    static extern uint NtQueryVolumeInformationFile(SafeFileHandle file, out Outcome outcome, [Out] uint[] value, int length, int kind);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern SafeFileHandle CreateFileW(string path, uint access, uint share, IntPtr security, uint creation, uint flags, IntPtr template);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern bool GetVolumeInformationByHandleW(SafeFileHandle file, IntPtr label, uint labelRoom, IntPtr serial, IntPtr longestName, IntPtr abilities, StringBuilder filesystem, int room);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetFileInformationByHandle(SafeFileHandle file, out Information information);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GetFileInformationByHandleEx(SafeFileHandle folder, int kind, [Out] byte[] entries, int length);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetFileInformationByHandle(SafeFileHandle file, int kind, ref uint value, uint size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetFilePointerEx(SafeFileHandle file, long to, IntPtr at, uint from);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool ReadFile(SafeFileHandle file, [Out] byte[] bytes, int count, out int done, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool WriteFile(SafeFileHandle file, byte[] bytes, int count, out int done, IntPtr overlapped);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetEndOfFile(SafeFileHandle file);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool FlushFileBuffers(SafeFileHandle file);
    [DllImport("cldapi.dll")]
    static extern int CfGetSyncRootInfoByHandle(SafeFileHandle file, int kind, [Out] byte[] information, int length, out int returned);

    static Exception Failed(string step) { return new Win32Exception(Marshal.GetLastWin32Error(), step + ": " + new Win32Exception(Marshal.GetLastWin32Error()).Message); }

    static void Check(uint status, string step) {
      switch (status) {
        case 0: return;
        case 0xC0000034: case 0xC000003A: case 0xC000000F: throw new Refusal("missing");
        case 0xC0000035: throw new Refusal("exists");
        case 0xC0000043: case 0xC0000056: throw new Refusal("in-use");
        case 0xC0000103: case 0xC00000BA: throw new Refusal("not-ordinary");
        default: throw new IOException(step + ": 0x" + status.ToString("x8"));
      }
    }

    /** The only use of a path. Whoever calls this checks what it led to. */
    public static SafeFileHandle OpenPath(string path, uint access) {
      string full = path.StartsWith(@"\\") ? path : @"\\?\" + path;
      var folder = CreateFileW(full, access, ShareRead | ShareWrite, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero);
      if (!folder.IsInvalid) return folder;
      int error = Marshal.GetLastWin32Error();
      if (error == 2 || error == 3) throw new Refusal("missing");
      if (error == 32) throw new Refusal("in-use");
      throw Failed("opening the workspace");
    }

    /** Opens one entry of an open folder. A link is opened itself, and never followed. */
    public static SafeFileHandle OpenIn(SafeFileHandle folder, string name, uint access, uint share, uint disposition, uint options, out bool created) {
      var text = Marshal.StringToHGlobalUni(name);
      var length = (ushort)(name.Length * 2);
      var pinned = GCHandle.Alloc(new Name { Length = length, Room = length, Text = text }, GCHandleType.Pinned);
      try {
        var target = new Target { Inside = folder.DangerousGetHandle(), Name = pinned.AddrOfPinnedObject(), Attributes = 0x40 };
        target.Length = Marshal.SizeOf(typeof(Target));
        SafeFileHandle file; Outcome outcome;
        uint status = NtCreateFile(out file, access | ReadAttributes | Synchronize, ref target, out outcome, IntPtr.Zero, 0x80, share, disposition, options | OneAtATime | NeverFollowLinks | ForBackup, IntPtr.Zero, 0);
        GC.KeepAlive(folder);
        if (status != 0) file.Dispose();
        Check(status, "opening " + name);
        created = outcome.Information == new IntPtr(2);
        return file;
      } finally {
        pinned.Free();
        Marshal.FreeHGlobal(text);
      }
    }

    public static Information Ask(SafeFileHandle file) {
      Information information;
      if (!GetFileInformationByHandle(file, out information)) throw Failed("asking what is open");
      return information;
    }

    /** Whether another computer holds it. That one could answer anything. */
    public static bool IsRemote(SafeFileHandle folder) {
      Outcome outcome; var device = new uint[2];
      Check(NtQueryVolumeInformationFile(folder, out outcome, device, 8, 4), "asking about the drive");
      return (device[1] & 0x10) != 0;
    }

    /** What the drive's filesystem calls itself. */
    public static string Filesystem(SafeFileHandle folder) {
      var name = new StringBuilder(64);
      if (!GetVolumeInformationByHandleW(folder, IntPtr.Zero, 0, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, name, name.Capacity)) throw Failed("asking about the filesystem");
      return name.ToString();
    }

    /** Whether Windows knows a program that keeps this folder in sync, such as OneDrive. */
    public static bool IsSynced(SafeFileHandle folder) {
      try { int length; return CfGetSyncRootInfoByHandle(folder, 0, new byte[8], 8, out length) == 0; }
      catch (DllNotFoundException) { return false; }
      catch (EntryPointNotFoundException) { return false; }
    }

    public static List<string> Names(SafeFileHandle folder) {
      var names = new List<string>();
      var entries = new byte[65536];
      for (int kind = 15; GetFileInformationByHandleEx(folder, kind, entries, entries.Length); kind = 14) {
        for (int at = 0, next = -1; next != 0; at += next) {
          next = BitConverter.ToInt32(entries, at);
          string name = Encoding.Unicode.GetString(entries, at + 68, BitConverter.ToInt32(entries, at + 60));
          if (name != "." && name != "..") names.Add(name);
        }
      }
      if (Marshal.GetLastWin32Error() != 18) throw Failed("listing a folder");
      return names;
    }

    public static byte[] ReadAll(SafeFileHandle file) {
      var bytes = new byte[Ask(file).Size];
      if (!SetFilePointerEx(file, 0, IntPtr.Zero, 0)) throw Failed("reading");
      for (int at = 0, done; at < bytes.Length; at += done) {
        var part = new byte[bytes.Length - at];
        if (!ReadFile(file, part, part.Length, out done, IntPtr.Zero)) throw Failed("reading");
        if (done == 0) throw new IOException("reading: the file became shorter");
        Buffer.BlockCopy(part, 0, bytes, at, done);
      }
      return bytes;
    }

    /** One call to the system, whatever the length. */
    public static void WriteAt(SafeFileHandle file, byte[] bytes, long at) {
      int done;
      if (!SetFilePointerEx(file, at, IntPtr.Zero, 0)) throw Failed("writing");
      if (!WriteFile(file, bytes, bytes.Length, out done, IntPtr.Zero)) throw Failed("writing");
      if (done != bytes.Length) throw new IOException("writing: not everything could be written");
    }

    public static bool Cut(SafeFileHandle file, long length) {
      return SetFilePointerEx(file, length, IntPtr.Zero, 0) && SetEndOfFile(file);
    }

    public static void Flush(SafeFileHandle file) {
      if (!FlushFileBuffers(file)) throw Failed("flushing");
    }

    /** Best effort: Windows doesn't document what flushing a folder guarantees. */
    public static void FlushFolder(SafeFileHandle folder) { FlushFileBuffers(folder); }

    /** Refused by Windows itself, in the same step, when anything has that name already. */
    public static void Rename(SafeFileHandle file, SafeFileHandle folder, string name) {
      int inside = IntPtr.Size, length = inside * 2, text = length + 4;
      // The first byte stays 0: it is what would allow replacing a file.
      var bytes = new byte[text + name.Length * 2 + 2];
      BitConverter.GetBytes(folder.DangerousGetHandle().ToInt64()).CopyTo(bytes, inside);
      BitConverter.GetBytes(name.Length * 2).CopyTo(bytes, length);
      Encoding.Unicode.GetBytes(name).CopyTo(bytes, text);
      var value = Marshal.AllocHGlobal(bytes.Length);
      try {
        Marshal.Copy(bytes, 0, value, bytes.Length);
        Outcome outcome;
        uint status = NtSetInformationFile(file, out outcome, value, bytes.Length, 10);
        GC.KeepAlive(folder);
        Check(status, "naming the file");
      } finally {
        Marshal.FreeHGlobal(value);
      }
    }

    /**
     * Removes what is open: at once, whatever still has it open for reading. Older
     * drives don't know that, and remove it once it is closed.
     */
    public static bool Remove(SafeFileHandle file) {
      uint now = 3, later = 1;
      return SetFileInformationByHandle(file, 21, ref now, 4) || SetFileInformationByHandle(file, 4, ref later, 4);
    }
  }

  public static class WorkspaceHelper {
    const uint FolderAccess = Windows.List | Windows.AddFile | Windows.AddFolder | Windows.Traverse;
    /** Without sharing the right to delete, so nobody can rename or replace it. */
    const uint HoldFolder = Windows.ShareRead | Windows.ShareWrite;

    /** Called before each step that changes something. Tests interrupt and attack here. */
    static Action<string> Before = step => { };

    static readonly Dictionary<string, SafeFileHandle> held = new Dictionary<string, SafeFileHandle>();
    static int last;

    /** Answers one request on each line, in order, until there are no more. */
    public static void Serve(TextReader input, TextWriter output) {
      string line;
      while ((line = input.ReadLine()) != null) {
        string answer;
        try { answer = "ok " + Answer(line.Split(' ')); }
        catch (Refusal refusal) { answer = "no " + refusal.Message; }
        catch (Exception error) { answer = "failed " + Convert.ToBase64String(Encoding.UTF8.GetBytes(error.Message)); }
        output.WriteLine(answer);
        output.Flush();
      }
    }

    static string Answer(string[] asked) {
      switch (asked[0]) {
        case "open": return Hold(OpenWorkspace(Text(asked[1]), asked[2], asked[3]));
        case "enter": return Hold(Enter(held[asked[1]], Text(asked[2]), asked[3] == "create"));
        case "kind": return KindOf(held[asked[1]], Text(asked[2]));
        case "create": return Hold(Create(held[asked[1]], Text(asked[2]), Bytes(asked[3])));
        case "publish": Publish(asked[1], held[asked[2]], Text(asked[3])); return "";
        case "stored": return OpenStored(held[asked[1]], Text(asked[2]));
        case "overwrite": Overwrite(held[asked[1]], held[asked[2]], Text(asked[3]), Bytes(asked[4])); return "";
        case "remove": return RemoveWhileFree(held[asked[1]], Text(asked[3]), asked[2] == "resuming", asked);
        case "synced": return IsSynced(Text(asked[1])) ? "yes" : "no";
        case "verified": return IsVerified(Text(asked[1])) ? "yes" : "no";
        case "close": Close(asked[1]); return "";
        default: throw new ArgumentException("unknown request " + asked[0]);
      }
    }

    static byte[] Bytes(string sent) { return Convert.FromBase64String(sent); }
    static string Text(string sent) { return Encoding.UTF8.GetString(Bytes(sent)); }

    static string Hold(SafeFileHandle file) {
      string number = (++last).ToString();
      held.Add(number, file);
      return number;
    }

    static void Close(string number) {
      SafeFileHandle file;
      if (!held.TryGetValue(number, out file)) return;
      held.Remove(number);
      file.Dispose();
    }

    // --- Folders ---

    static SafeFileHandle OpenWorkspace(string path, string volume, string index) {
      var folder = Windows.OpenPath(path, FolderAccess | Windows.ReadAttributes | Windows.Synchronize);
      try {
        var found = Windows.Ask(folder);
        bool claimed = found.IsFolder && !found.IsLink && found.Volume.ToString() == volume && found.Index.ToString() == index;
        if (!claimed || Windows.IsRemote(folder)) throw new Refusal("replaced");
        if (!IsVerified(folder)) throw new Refusal("unverified");
        if (Windows.IsSynced(folder)) throw new Refusal("synced");
        return folder;
      } catch { folder.Dispose(); throw; }
    }

    static bool IsSynced(string path) {
      using (var folder = Windows.OpenPath(path, Windows.ReadAttributes)) return Windows.IsSynced(folder);
    }

    /** The one filesystem that what is done here was tested on. */
    static bool IsVerified(SafeFileHandle folder) { return Windows.Filesystem(folder) == "NTFS"; }
    static bool IsVerified(string path) {
      using (var folder = Windows.OpenPath(path, Windows.ReadAttributes)) return IsVerified(folder);
    }

    static SafeFileHandle Enter(SafeFileHandle parent, string name, bool create) {
      bool created;
      if (create) Before("folder");
      var folder = Windows.OpenIn(parent, name, FolderAccess, HoldFolder, create ? Windows.ExistingOrNew : Windows.Existing, Windows.Folder, out created);
      try {
        if (Windows.Ask(folder).IsLink) throw new Refusal("not-ordinary");
        if (created) Windows.FlushFolder(parent);
        return folder;
      } catch { folder.Dispose(); throw; }
    }

    static string KindOf(SafeFileHandle folder, string name) {
      bool created;
      try {
        using (var entry = Windows.OpenIn(folder, name, 0, HoldFolder | Windows.ShareDelete, Windows.Existing, 0, out created)) {
          var found = Windows.Ask(entry);
          return found.IsLink ? "link" : found.IsFolder ? "folder" : "file";
        }
      } catch (Refusal refusal) {
        if (refusal.Message == "missing") return "none";
        throw;
      }
    }

    // --- A new file ---

    /** Written whole and flushed, under a name of its own. It stays open, so others can only read it. */
    static SafeFileHandle Create(SafeFileHandle folder, string name, byte[] contents) {
      bool created;
      Before("create");
      var file = Windows.OpenIn(folder, name, Windows.Write | Windows.Delete, Windows.ShareRead, Windows.New, Windows.File, out created);
      try {
        Before("write");
        Windows.WriteAt(file, contents, 0);
        Before("flush");
        Windows.Flush(file);
        return file;
      } catch { file.Dispose(); throw; }
    }

    static void Publish(string number, SafeFileHandle folder, string name) {
      Before("rename");
      Windows.Rename(held[number], folder, name);
      Before("flush folder");
      Windows.FlushFolder(folder);
      Close(number);
    }

    // --- A stored file ---

    /**
     * Opens a stored file and shares it with nobody. Windows refuses that while
     * any other program could still write to it: through an open file, or through
     * one that it closed and still has in its memory. Nobody can start to, either,
     * until it is closed.
     */
    static string OpenStored(SafeFileHandle folder, string name) {
      for (int attempt = 1; ; attempt++) {
        try {
          bool created;
          var file = Windows.OpenIn(folder, name, Windows.Read | Windows.Write, Windows.ShareNothing, Windows.Existing, Windows.File, out created);
          try {
            var found = Windows.Ask(file);
            if (found.IsLink) throw new Refusal("not-ordinary");
            if (found.Names != 1) throw new Refusal("other-name");
            string contents = Convert.ToBase64String(Windows.ReadAll(file));
            return Hold(file) + " " + contents;
          } catch { file.Dispose(); throw; }
        } catch (Refusal refusal) {
          // Another program, such as a virus scanner, may have it for a moment.
          if (refusal.Message != "in-use" || attempt == 20) throw;
          Thread.Sleep(25);
        }
      }
    }

    /**
     * Writes over a stored file. It stays readable whenever this is interrupted:
     * each step is one call, and blanks at the end of a document say nothing. The
     * complete new contents are on the drive first, in a file that Windows removes
     * when it is closed. If the power fails, that one stays.
     */
    static void Overwrite(SafeFileHandle file, SafeFileHandle spareFolder, string spareName, byte[] after) {
      bool created;
      Before("spare");
      using (var spare = Windows.OpenIn(spareFolder, spareName, Windows.Write | Windows.Delete, Windows.ShareRead | Windows.ShareDelete, Windows.New, Windows.File | Windows.RemoveWhenClosed, out created)) {
        Windows.WriteAt(spare, after, 0);
        Windows.Flush(spare);
        Windows.FlushFolder(spareFolder);

        byte[] before = Windows.ReadAll(file);
        int size = Math.Max(before.Length, after.Length);
        // The room first, so that a full drive is noticed while the old text is whole.
        if (size > before.Length) {
          Before("grow");
          Windows.WriteAt(file, Padded(new byte[0], size - before.Length), before.Length);
        }
        try {
          Before("overwrite");
          Windows.WriteAt(file, Padded(after, size), 0);
        } catch {
          // What went wrong first is what has to be reported.
          try { Windows.WriteAt(file, Padded(before, size), 0); } catch (Exception) { }
          throw;
        }
        Before("cut");
        // Refused while another program has it in its memory for reading. The
        // blanks stay then, and what was saved is whole either way.
        if (size > after.Length) Windows.Cut(file, after.Length);
        Before("flush");
        Windows.Flush(file);
      }
    }

    static byte[] Padded(byte[] text, int size) {
      var bytes = new byte[size];
      for (int i = text.Length; i < size; i++) bytes[i] = 32;
      Buffer.BlockCopy(text, 0, bytes, 0, text.Length);
      return bytes;
    }

    // --- Removing ---

    /** Removes what is planned, and keeps one name free from before the first check to the end. */
    static string RemoveWhileFree(SafeFileHandle root, string free, bool skipMissing, string[] asked) {
      try {
        using (free == "" ? null : Reserve(root, free)) return RemovePlan(root, skipMissing, asked);
      } catch (Refusal refusal) {
        // Windows refuses the name of a folder or a link for what it is. Somebody has it.
        return refusal.Message == "not-ordinary" ? "exists" : refusal.Message;
      }
    }

    /**
     * Takes a name that nothing has, and shares it with nobody. Looking whether it is
     * free would say nothing about the next moment. Windows gives it back when it is
     * closed, however that comes about.
     */
    static SafeFileHandle Reserve(SafeFileHandle folder, string name) {
      bool created;
      Before("reserve");
      return Windows.OpenIn(folder, name, Windows.Delete, Windows.ShareNothing, Windows.New, Windows.File | Windows.RemoveWhenClosed, out created);
    }

    /** One step's file or folder, held from its check to its removal. */
    class Step { public string Path, Stamp; public SafeFileHandle File; public bool IsFolder { get { return Stamp == ""; } } }

    /**
     * Removes files with the expected contents, and folders that hold nothing else.
     * Everything is open and checked before the first is removed, so a plan that
     * can't be done starts nothing.
     */
    static string RemovePlan(SafeFileHandle root, bool skipMissing, string[] asked) {
      var steps = new List<Step>();
      for (int i = 4; i < asked.Length; i += 2) steps.Add(new Step { Path = Text(asked[i]), Stamp = asked[i + 1] });
      try {
        // Folders come after their contents, so backwards each is held before
        // anything in it is looked for.
        int files = 0, gone = 0;
        for (int i = steps.Count - 1; i >= 0; i--) {
          var step = steps[i];
          step.File = OpenStep(root, step, steps);
          if (step.IsFolder) continue;
          files++;
          if (step.File == null) gone++;
        }
        if (gone == files) return "missing";
        if (gone > 0 && !skipMissing) return "changed";
        foreach (var step in steps) if (step.IsFolder && step.File != null) CheckListed(step, steps);
        return Remove(steps);
      } catch (Refusal refusal) {
        return refusal.Message == "not-ordinary" ? "refused" : refusal.Message;
      } finally {
        foreach (var step in steps) if (step.File != null) step.File.Dispose();
      }
    }

    static bool Same(string one, string other) { return String.Equals(one, other, StringComparison.OrdinalIgnoreCase); }

    /** Opens and checks one step, or answers null when it is gone. */
    static SafeFileHandle OpenStep(SafeFileHandle root, Step step, List<Step> steps) {
      int cut = step.Path.LastIndexOf('\\');
      var parent = root;
      if (cut >= 0) {
        var holder = steps.Find(other => other.IsFolder && Same(other.Path, step.Path.Substring(0, cut)));
        if (holder == null) throw new ArgumentException("the folder of " + step.Path + " isn't in the plan");
        if (holder.File == null) return null;
        parent = holder.File;
      }
      bool created;
      SafeFileHandle file;
      try {
        file = Windows.OpenIn(parent, step.Path.Substring(cut + 1), Windows.Delete | (step.IsFolder ? Windows.List | Windows.Traverse : Windows.Read), step.IsFolder ? HoldFolder : Windows.ShareRead, Windows.Existing, step.IsFolder ? Windows.Folder : Windows.File, out created);
      } catch (Refusal refusal) {
        if (refusal.Message == "missing") return null;
        throw;
      }
      try {
        if (Windows.Ask(file).IsLink) throw new Refusal("refused");
        if (step.IsFolder) return file;
        using (var sha = SHA256.Create()) {
          string actual = BitConverter.ToString(sha.ComputeHash(Windows.ReadAll(file))).Replace("-", "").ToLowerInvariant();
          if (actual != step.Stamp) throw new Refusal("changed");
        }
        return file;
      } catch { file.Dispose(); throw; }
    }

    /** Refuses a folder that holds anything that isn't one of the steps. */
    static void CheckListed(Step folder, List<Step> steps) {
      foreach (string name in Windows.Names(folder.File)) {
        string inside = folder.Path + @"\" + name;
        if (!steps.Exists(step => Same(step.Path, inside))) throw new Refusal("changed");
      }
    }

    static string Remove(List<Step> steps) {
      bool started = false;
      foreach (var step in steps) {
        if (step.File == null) continue;
        Before("remove");
        if (!Windows.Remove(step.File)) {
          if (started) return "incomplete";
          throw new IOException("removing: " + Marshal.GetLastWin32Error());
        }
        started = true;
        step.File.Dispose();
      }
      return "removed";
    }
  }
}
`;
