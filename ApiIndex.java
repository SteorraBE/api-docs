import java.nio.file.*;
import java.util.*;
import java.util.stream.*;
import javax.lang.model.SourceVersion;
import javax.lang.model.element.*;
import jdk.javadoc.doclet.*;

public class ApiIndex implements Doclet {
    public String getName() { return "Steorra API index"; }
    public SourceVersion getSupportedSourceVersion() { return SourceVersion.RELEASE_21; }
    public void init(Locale locale, Reporter reporter) {}
    public Set<? extends Option> getSupportedOptions() { return Set.of(); }
    private static String simple(Object text) {
        return text.toString().replaceAll("(?:\\b[a-z_][a-z_0-9]*\\.)+([A-Z])", "$1");
    }
    private static String generic(List<? extends TypeParameterElement> params) {
        if (params.isEmpty()) return "";
        return params.stream().map(p -> {
            var bounds = p.getBounds().stream().map(ApiIndex::simple).filter(x -> !x.equals("Object")).toList();
            return p.getSimpleName() + (bounds.isEmpty() ? "" : " extends " + String.join(" & ", bounds));
        }).collect(Collectors.joining(", ", "<", "> "));
    }
    public boolean run(DocletEnvironment env) {
        var rows = new ArrayList<String>();
        for (var e : env.getIncludedElements()) {
            if (!(e instanceof TypeElement t) || !t.getModifiers().contains(Modifier.PUBLIC)) continue;
            String pkg = env.getElementUtils().getPackageOf(t).getQualifiedName().toString();
            String name = t.getQualifiedName().toString().substring(pkg.length()+1);
            String parent = simple(t.getSuperclass());
            String header = t.getKind().name().toLowerCase(Locale.ROOT) + " " + name + generic(t.getTypeParameters()).strip();
            if (t.getKind()==ElementKind.CLASS && !parent.equals("Object")) header += " extends " + parent;
            if (!t.getInterfaces().isEmpty()) header += (t.getKind()==ElementKind.INTERFACE ? " extends " : " implements ") +
                t.getInterfaces().stream().map(ApiIndex::simple).collect(Collectors.joining(", "));
            rows.add(String.join("\t",pkg,name,"type",name,header));
            for (var member : t.getEnclosedElements()) {
                var mods = member.getModifiers();
                if (!mods.contains(Modifier.PUBLIC) && !mods.contains(Modifier.PROTECTED)) continue;
                String key = member.getSimpleName().toString();
                String sig = mods.contains(Modifier.PROTECTED) ? "protected " : "";
                if (mods.contains(Modifier.STATIC)) sig += "static ";
                String kind;
                if (member instanceof ExecutableElement m) {
                    if (List.of("equals","toString","hashCode").contains(key) && t.getKind()==ElementKind.RECORD) continue;
                    boolean ctor = m.getKind()==ElementKind.CONSTRUCTOR;
                    kind = ctor ? "Constructors" : "Methods";
                    if (ctor) key = t.getSimpleName().toString();
                    sig += generic(m.getTypeParameters()) + (ctor ? "" : simple(m.getReturnType())+" ") + key;
                    var args = new ArrayList<String>();
                    for (var p : m.getParameters()) {
                        String type = simple(p.asType());
                        if (m.isVarArgs() && p.equals(m.getParameters().getLast())) type = type.replaceFirst("\\[\\]$", "...");
                        args.add(type+" "+p.getSimpleName());
                    }
                    sig += "(" + String.join(", ",args) + ")";
                    if (!m.getThrownTypes().isEmpty()) sig += " throws "+m.getThrownTypes().stream().map(ApiIndex::simple).collect(Collectors.joining(", "));
                } else if (member instanceof VariableElement v && v.getKind().isField()) {
                    kind = "Fields";
                    sig += (mods.contains(Modifier.FINAL)?"final ":"")+simple(v.asType())+" "+key;
                    if (v.getConstantValue()!=null) sig += " = "+env.getElementUtils().getConstantExpression(v.getConstantValue());
                } else continue;
                rows.add(String.join("\t",pkg,name,kind,key,sig));
            }
        }
        try { Files.write(Path.of("symbols.tsv"),rows); }
        catch (Exception ex) { throw new IllegalStateException(ex); }
        return true;
    }
}
