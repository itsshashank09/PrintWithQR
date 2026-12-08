package in.printwithqr;

import java.io.File;
import org.sejda.core.service.DefaultTaskExecutionService;
import org.sejda.model.input.PdfFileSource;
import org.sejda.model.output.DirectoryTaskOutput;
import org.sejda.model.parameter.ExtractPagesParameters;
import org.sejda.model.pdf.page.PageRange;

/** Headless bridge to the same Sejda engine used by PDFsam. */
public class PdfExtract {
    public static void main(String[] args) {
        if (args.length != 4) throw new IllegalArgumentException("Expected input, output directory, page numbers, invert flag");
        var parameters = new ExtractPagesParameters();
        parameters.addSource(PdfFileSource.newInstanceNoPassword(new File(args[0])));
        parameters.setOutput(new DirectoryTaskOutput(new File(args[1])));
        for (String page : args[2].split(",")) {
            int value = Integer.parseInt(page);
            parameters.addPageRange(new PageRange(value, value));
        }
        parameters.setInvertSelection(Boolean.parseBoolean(args[3]));
        new DefaultTaskExecutionService().execute(parameters);
    }
}
