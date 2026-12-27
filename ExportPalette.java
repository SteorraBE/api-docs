import com.jaiden.steorra.core.network.bedrock.registry.BedrockVanillaBlockData;
import java.io.*;
import java.nio.file.*;
import java.util.zip.GZIPOutputStream;

class ExportPalette {
    public static void main(String[] args) throws IOException {
        var registry = BedrockVanillaBlockData.load().blockStates();
        try (var out = new DataOutputStream(new GZIPOutputStream(Files.newOutputStream(Path.of("public/assets/converter/palette.bin"))))) {
            for (int i = 0; i < registry.stateCount(); i++) {
                var state = registry.state(i);
                out.writeBoolean(state.equals(registry.type(state.identifier()).defaultState()));
                out.writeUTF(state.identifier());
                out.writeShort(state.properties().size());
                for (var property : state.properties().entrySet()) {
                    out.writeUTF(property.getKey());
                    switch (property.getValue()) {
                        case Boolean b -> { out.writeByte(0); out.writeBoolean(b); }
                        case Integer n -> { out.writeByte(1); out.writeInt(n); }
                        case String s -> { out.writeByte(2); out.writeUTF(s); }
                        default -> throw new IOException(property.getKey());
                    }
                }
            }
        }
    }
}
