package in.printwithqr;

import java.io.File;
import org.jodconverter.core.office.OfficeUtils;
import org.jodconverter.local.JodConverter;
import org.jodconverter.local.office.LocalOfficeManager;

/** JODConverter + LibreOffice; no user-supplied command-line flags. */
public class OfficeConvert {
    public static void main(String[] args) throws Exception {
        if (args.length != 2) throw new IllegalArgumentException("Expected input and output");
        var manager = LocalOfficeManager.install();
        try {
            manager.start();
            JodConverter.convert(new File(args[0])).to(new File(args[1])).execute();
        } finally {
            OfficeUtils.stopQuietly(manager);
        }
    }
}
