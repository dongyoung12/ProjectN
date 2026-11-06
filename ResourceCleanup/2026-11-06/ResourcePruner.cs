using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Collections.Concurrent;
using System.Threading;
using System.Threading.Tasks;
using System.Security.Cryptography;

// Offline dependency analysis. This class never deletes or moves project files.
public static class ResourcePruner
{
    static readonly Regex GuidPattern = new Regex(@"guid:\s*([a-fA-F0-9]{32})", RegexOptions.Compiled);
    static readonly Regex IncludePattern = new Regex("#include(?:_with_pragmas)?\\s*[\"<]([^\">]+)[\">]", RegexOptions.Compiled);
    static readonly HashSet<string> TextExtensions = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
        ".anim", ".controller", ".overridecontroller", ".prefab", ".asset", ".mat", ".unity",
        ".playable", ".spriteatlas", ".spriteatlasv2", ".terrainlayer", ".rendertexture",
        ".lighting", ".shader", ".compute", ".shadersubgraph", ".shadergraph", ".json", ".asmdef", ".asmref"
    };
    public static void Index(string project, string output)
    {
        Directory.CreateDirectory(output);
        var all = new DirectoryInfo(Path.Combine(project,"Assets")).EnumerateFiles("*", SearchOption.AllDirectories).ToArray();
        using (var w = new StreamWriter(Path.Combine(output,"inventory.tsv"),false,new UTF8Encoding(false)))
            foreach (var f in all) w.WriteLine(f.FullName.Substring(project.Length+1).Replace('\\','/')+"\t"+f.Length);
        var metas = all.Where(f=>f.Extension.Equals(".meta",StringComparison.OrdinalIgnoreCase)).ToArray();
        var records = new ConcurrentBag<string>(); int done=0;
        Parallel.ForEach(metas,new ParallelOptions{MaxDegreeOfParallelism=8}, f=> {
            using(var reader=new StreamReader(f.FullName)) {
                for(int line=0;line<12;line++) {
                    string s=reader.ReadLine(); if(s==null)break;
                    var m=GuidPattern.Match(s); if(!m.Success)continue;
                    records.Add(m.Groups[1].Value.ToLowerInvariant()+"\t"+f.FullName.Substring(project.Length+1,f.FullName.Length-project.Length-6).Replace('\\','/')); break;
                }
            }
            int n=Interlocked.Increment(ref done);if(n%50000==0)Console.WriteLine("Indexed metadata: "+n+" / "+metas.Length);
        });
        File.WriteAllLines(Path.Combine(output,"guid-index.tsv"),records,new UTF8Encoding(false));
        Console.WriteLine("Inventory complete: "+all.Length+" files, "+records.Count+" GUIDs");
    }
    static bool Managed(string p) {return p=="Assets/DGB" || p=="Assets/DGB.meta" || p.StartsWith("Assets/DGB/") || p=="Assets/Epic Toon FX" || p=="Assets/Epic Toon FX.meta" || p.StartsWith("Assets/Epic Toon FX/") || p=="Assets/Layer Lab" || p=="Assets/Layer Lab.meta" || p.StartsWith("Assets/Layer Lab/");}
    public static void Plan(string project,string output,string[] seedPrefixes,string[] seedFiles)
    {
        var sizes=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
        foreach(var l in File.ReadLines(Path.Combine(output,"inventory.tsv"))) {var a=l.Split('\t');sizes.Add(a[0],long.Parse(a[1]));}
        var guids=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        using(var duplicate=new StreamWriter(Path.Combine(output,"duplicate-guids.tsv")))
        foreach(var l in File.ReadLines(Path.Combine(output,"guid-index.tsv"))) {var a=l.Split('\t');if(guids.ContainsKey(a[0]))duplicate.WriteLine(l+"\t"+guids[a[0]]);else guids.Add(a[0],a[1]);}
        var kept=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var queue=new Queue<string>();
        Action<string> add = p=> {if(sizes.ContainsKey(p)&&kept.Add(p))queue.Enqueue(p);};
        foreach(var p in sizes.Keys) {
            if(p.EndsWith(".meta",StringComparison.OrdinalIgnoreCase))continue;
            if(!Managed(p)||seedPrefixes.Any(s=>p.StartsWith(s,StringComparison.OrdinalIgnoreCase))||seedFiles.Contains(p,StringComparer.OrdinalIgnoreCase))add(p);
        }
        using(var seed=new StreamWriter(Path.Combine(output,"seed-files.txt")))foreach(var p in kept.OrderBy(x=>x))seed.WriteLine(p);
        var missing=new HashSet<string>();var edges=new HashSet<string>();var binary=new HashSet<string>();int processed=0;
        Action<string,string> scan = (source,content)=> {
            foreach(Match m in GuidPattern.Matches(content)) {
                var g=m.Groups[1].Value.ToLowerInvariant();
                if(g.StartsWith("0000000000000000"))continue;
                string dep;
                if(guids.TryGetValue(g,out dep)) {
                    if(sizes.ContainsKey(dep)) {add(dep);edges.Add(source+"\t"+dep+"\t"+g);}
                    else if(Directory.Exists(Path.Combine(project,dep))) {add(dep+".meta");}
                    else missing.Add(source+"\t"+g);
                }else missing.Add(source+"\t"+g);
            }
        };
        // Project configuration can reference assets that are not referenced by a scene.
        foreach(var f in new DirectoryInfo(Path.Combine(project,"ProjectSettings")).EnumerateFiles("*.asset",SearchOption.AllDirectories))
            scan(Path.GetRelativePath(project,f.FullName).Replace('\\','/'),File.ReadAllText(f.FullName));
        while(queue.Count>0) {
            var p=queue.Dequeue();var path=Path.Combine(project,p);processed++;
            if(p.EndsWith(".meta",StringComparison.OrdinalIgnoreCase))scan(p,File.ReadAllText(path));
            else {
                add(p+".meta");
                if(p.StartsWith("Assets/DGB/")&&!p.StartsWith("Assets/DGB/_DecodedTextures/")&&p.EndsWith(".png",StringComparison.OrdinalIgnoreCase))
                    add("Assets/DGB/_DecodedTextures/"+p.Substring("Assets/DGB/".Length));
                if(TextExtensions.Contains(Path.GetExtension(p))) {
                    using(var r=new StreamReader(path)) {
                        var head=new char[64];int n=r.Read(head,0,64);
                        if(new string(head,0,n).IndexOf('\0')>=0)binary.Add(p);
                        else {
                            string content=new string(head,0,n)+r.ReadToEnd();scan(p,content);
                            if(Path.GetExtension(p)==".shader"||Path.GetExtension(p)==".compute")
                            foreach(Match m in IncludePattern.Matches(content)) {
                                string inc=m.Groups[1].Value;
                                string rel=inc.StartsWith("Assets/")?inc:Path.GetRelativePath(project,Path.GetFullPath(Path.Combine(Path.GetDirectoryName(path),inc))).Replace('\\','/');
                                if(sizes.ContainsKey(rel))add(rel);
                            }
                        }
                    }
                }
            }
            var parent=Path.GetDirectoryName(p);
            while(!String.IsNullOrEmpty(parent)&&parent!="Assets") {add(parent.Replace('\\','/')+".meta");parent=Path.GetDirectoryName(parent);}
            if(processed%10000==0)Console.WriteLine("Dependency files scanned: "+processed+"; pending: "+queue.Count);
        }
        using(var w=new StreamWriter(Path.Combine(output,"keep-files.tsv"),false,new UTF8Encoding(false)))foreach(var p in kept.OrderBy(x=>x))w.WriteLine(p+"\t"+sizes[p]);
        using(var w=new StreamWriter(Path.Combine(output,"exclude-files.tsv"),false,new UTF8Encoding(false)))foreach(var p in sizes.Keys.Where(p=>!kept.Contains(p)).OrderBy(x=>x))w.WriteLine(p+"\t"+sizes[p]);
        File.WriteAllLines(Path.Combine(output,"dependencies.tsv"),edges.OrderBy(x=>x),new UTF8Encoding(false));
        File.WriteAllLines(Path.Combine(output,"preexisting-unresolved-references.tsv"),missing.OrderBy(x=>x),new UTF8Encoding(false));
        File.WriteAllLines(Path.Combine(output,"binary-assets.txt"),binary.OrderBy(x=>x),new UTF8Encoding(false));
        long before=sizes.Values.Sum(),after=kept.Sum(p=>sizes[p]);
        File.WriteAllLines(Path.Combine(output,"summary.tsv"),new[]{"beforeFiles\t"+sizes.Count,"beforeBytes\t"+before,"afterFiles\t"+kept.Count,"afterBytes\t"+after,"unresolvedReferencePairs\t"+missing.Count,"binaryAssets\t"+binary.Count});
        Console.WriteLine("PLAN: "+sizes.Count+" -> "+kept.Count+" files; "+before+" -> "+after+" bytes");
        foreach(var g in kept.GroupBy(p=>{var a=p.Split('/');return a.Length>3?String.Join("/",a,0,4):p;} ).OrderByDescending(g=>g.Sum(p=>sizes[p])).Take(20))
            Console.WriteLine(g.Key+"\t"+g.Count()+"\t"+g.Sum(p=>sizes[p]));
    }
    public static void Stage(string project,string output,string stage)
    {
        var before=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
        foreach(var l in File.ReadLines(Path.Combine(output,"inventory.tsv"))) {var a=l.Split('\t');if(Managed(a[0]))before.Add(a[0],long.Parse(a[1]));}
        var current=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
        foreach(var folder in new[]{"DGB","Epic Toon FX","Layer Lab"}) {
            var dir=new DirectoryInfo(Path.Combine(project,"Assets",folder));
            if(dir.Exists)foreach(var f in dir.EnumerateFiles("*",SearchOption.AllDirectories))current.Add(f.FullName.Substring(project.Length+1).Replace('\\','/'),f.Length);
            var meta=new FileInfo(dir.FullName+".meta");if(meta.Exists)current.Add("Assets/"+folder+".meta",meta.Length);
        }
        if(before.Count!=current.Count||before.Any(k=>!current.ContainsKey(k.Key)||current[k.Key]!=k.Value))
            throw new IOException("Resources changed after inventory. Reindex before applying.");
        var selected=File.ReadLines(Path.Combine(output,"keep-files.tsv")).Select(l=>l.Split('\t')[0]).Where(Managed).ToArray();
        var allowed=new HashSet<string>(selected,StringComparer.OrdinalIgnoreCase);
        if(Directory.Exists(stage))foreach(var f in new DirectoryInfo(stage).EnumerateFiles("*",SearchOption.AllDirectories))
            if(!allowed.Contains(f.FullName.Substring(stage.Length+1).Replace('\\','/')))throw new IOException("Unexpected staging file: "+f.FullName);
        Directory.CreateDirectory(stage);int done=0;var hashes=new ConcurrentBag<string>();
        Parallel.ForEach(selected,new ParallelOptions{MaxDegreeOfParallelism=8},p=> {
            var source=Path.GetFullPath(Path.Combine(project,p));var target=Path.GetFullPath(Path.Combine(stage,p));
            if(!source.StartsWith(Path.Combine(project,"Assets")+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)||!target.StartsWith(stage+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("Path escaped the allowed root.");
            Directory.CreateDirectory(Path.GetDirectoryName(target));string h1=Hash(source);
            if(!File.Exists(target)||Hash(target)!=h1)File.Copy(source,target,true);
            if(Hash(target)!=h1)throw new IOException("Copy verification failed: "+p);
            hashes.Add(p+"\t"+h1);int n=Interlocked.Increment(ref done);
            if(n%10000==0)Console.WriteLine("Copied and verified files: "+n);
        });
        File.WriteAllLines(Path.Combine(output,"kept-hashes.tsv"),hashes.OrderBy(x=>x),new UTF8Encoding(false));
        Console.WriteLine("Staged and SHA-256 verified: "+done+" files");
    }
    static string Hash(string path) {using(var s=File.OpenRead(path))using(var sha=SHA256.Create())return Convert.ToHexString(sha.ComputeHash(s));}
    static string CheckedPath(string project,string path)
    {
        var absolute=Path.GetFullPath(path);
        if(!absolute.StartsWith(project+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("Path escaped project: "+absolute);
        return absolute;
    }
    static void MergeArchive(string project,string source,string destination,string duplicateRoot,string sourceRoot)
    {
        source=CheckedPath(project,source);destination=CheckedPath(project,destination);
        if(!Directory.Exists(destination)) {
            try {Directory.Move(source,destination);return;}
            catch(UnauthorizedAccessException) {Directory.CreateDirectory(destination);}
            catch(IOException) {if(!Directory.Exists(source)||Directory.Exists(destination))throw;Directory.CreateDirectory(destination);}
        }
        foreach(var file in Directory.GetFiles(source)) {
            string target=CheckedPath(project,Path.Combine(destination,Path.GetFileName(file)));
            if(File.Exists(target)) {
                string sourceHash=Hash(file),targetHash=Hash(target);
                var duplicate=CheckedPath(project,Path.Combine(duplicateRoot,Path.GetRelativePath(sourceRoot,file)));
                if(sourceHash!=targetHash) {
                    // An open Editor can regenerate metadata after the original was archived.
                    // Preserve both versions; the previously archived original remains in Assets/.
                    duplicate=CheckedPath(project,Path.Combine(duplicateRoot,"RegeneratedDuringImport",Path.GetRelativePath(sourceRoot,file)));
                    Directory.CreateDirectory(Path.GetDirectoryName(duplicateRoot));
                    File.AppendAllText(Path.Combine(Path.GetDirectoryName(duplicateRoot),"regenerated-files.tsv"),file+"\t"+sourceHash+"\t"+targetHash+Environment.NewLine);
                }
                Directory.CreateDirectory(Path.GetDirectoryName(duplicate));File.Move(file,duplicate);
            }else File.Move(file,target);
        }
        foreach(var dir in Directory.GetDirectories(source))MergeArchive(project,dir,Path.Combine(destination,Path.GetFileName(dir)),duplicateRoot,sourceRoot);
    }
    static void ActivateTree(string project,string source,string destination)
    {
        source=CheckedPath(project,source);destination=CheckedPath(project,destination);
        if(!Directory.Exists(destination)) {Directory.Move(source,destination);return;}
        foreach(var file in Directory.GetFiles(source))File.Move(file,CheckedPath(project,Path.Combine(destination,Path.GetFileName(file))));
        foreach(var dir in Directory.GetDirectories(source))ActivateTree(project,dir,Path.Combine(destination,Path.GetFileName(dir)));
    }
    // Also completes a previously interrupted provider-based move without discarding files.
    public static void ArchiveAndActivate(string project,string stage,string backup)
    {
        foreach(var folder in new[]{"DGB","Epic Toon FX","Layer Lab"}) {
            string source=CheckedPath(project,Path.Combine(project,"Assets",folder));
            string destination=CheckedPath(project,Path.Combine(backup,"Assets",folder));
            string prepared=CheckedPath(project,Path.Combine(stage,"Assets",folder));
            if(Directory.Exists(source)) {
                MergeArchive(project,source,destination,CheckedPath(project,Path.Combine(backup,"DuplicateFiles",folder)),source);
                if(Directory.Exists(source)) {
                    var empty=CheckedPath(project,Path.Combine(backup,"EmptyOriginalContainers",folder));
                    Directory.CreateDirectory(Path.GetDirectoryName(empty));
                    try {Directory.Move(source,empty);}
                    catch(UnauthorizedAccessException) {if(Directory.EnumerateFiles(source,"*",SearchOption.AllDirectories).Any())throw;}
                    catch(IOException) {if(Directory.EnumerateFiles(source,"*",SearchOption.AllDirectories).Any())throw;}
                }
            }
            if(File.Exists(source+".meta"))File.Move(source+".meta",destination+".meta");
            if(Directory.Exists(prepared))ActivateTree(project,prepared,source);
            if(File.Exists(prepared+".meta"))File.Move(prepared+".meta",source+".meta");
            File.AppendAllText(Path.Combine(backup,"operations.log"),"Archived original and activated selection: "+folder+Environment.NewLine);
            Console.WriteLine("Activated selection: "+folder);
        }
    }
    public static void VerifyArchive(string output,string backup)
    {
        var expected=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
        foreach(var l in File.ReadLines(Path.Combine(output,"inventory.tsv"))) {var a=l.Split('\t');if(Managed(a[0]))expected.Add(a[0],long.Parse(a[1]));}
        int count=0;long bytes=0;
        foreach(var f in new DirectoryInfo(Path.Combine(backup,"Assets")).EnumerateFiles("*",SearchOption.AllDirectories)) {
            string p=f.FullName.Substring(backup.Length+1).Replace('\\','/');
            if(!expected.ContainsKey(p)||expected[p]!=f.Length)throw new IOException("Backup mismatch: "+p);
            count++;bytes+=f.Length;
        }
        if(count!=expected.Count)throw new IOException("Backup file count mismatch.");
        File.WriteAllText(Path.Combine(output,"backup-verification.txt"),"Files: "+count+"\nBytes: "+bytes+"\nErrors: 0\n");
        Console.WriteLine("Original backup verified: "+count+" files, "+bytes+" bytes");
    }
    public static void Verify(string project,string output)
    {
        var expected=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
        foreach(var l in File.ReadLines(Path.Combine(output,"keep-files.tsv"))) {var a=l.Split('\t');expected.Add(a[0],long.Parse(a[1]));}
        var actual=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
        foreach(var f in new DirectoryInfo(Path.Combine(project,"Assets")).EnumerateFiles("*",SearchOption.AllDirectories))actual.Add(f.FullName.Substring(project.Length+1).Replace('\\','/'),f.Length);
        var errors=new List<string>();
        foreach(var kv in expected)if(!actual.ContainsKey(kv.Key)||actual[kv.Key]!=kv.Value)errors.Add("Missing/changed: "+kv.Key);
        foreach(var p in actual.Keys)if(!expected.ContainsKey(p))errors.Add("Unexpected: "+p);
        Parallel.ForEach(File.ReadLines(Path.Combine(output,"kept-hashes.tsv")),new ParallelOptions{MaxDegreeOfParallelism=8},l=> {
            var a=l.Split('\t');if(!actual.ContainsKey(a[0])||Hash(Path.Combine(project,a[0]))!=a[1])lock(errors)errors.Add("Hash mismatch: "+a[0]);
        });
        int edges=0;
        foreach(var l in File.ReadLines(Path.Combine(output,"dependencies.tsv"))) {var a=l.Split('\t');edges++;if(!actual.ContainsKey(a[1]))errors.Add("Broken reference: "+l);}
        File.WriteAllLines(Path.Combine(output,"verification-errors.txt"),errors);
        string report="Files: "+actual.Count+"\nBytes: "+actual.Values.Sum()+"\nDependency edges checked: "+edges+"\nErrors: "+errors.Count+"\n";
        File.WriteAllText(Path.Combine(output,"verification.txt"),report);
        Console.WriteLine(report);if(errors.Count>0)throw new IOException("Verification failed; inspect verification-errors.txt");
    }
}
