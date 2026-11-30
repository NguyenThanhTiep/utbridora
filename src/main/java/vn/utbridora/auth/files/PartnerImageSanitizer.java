package vn.utbridora.auth.files;
import java.io.*;import javax.imageio.ImageIO;import org.springframework.web.multipart.MultipartFile;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
/** Decode/re-encode before private staging/scanning; originals and EXIF/GPS are never retained. */
final class PartnerImageSanitizer {
    static byte[] sanitize(MultipartFile file)throws IOException{
        if(file.getContentType()==null||!java.util.Set.of("image/png","image/jpeg").contains(file.getContentType())||file.getSize()>2097152)throw failure(422,"BUSINESS_VALIDATION");
        try(var input=new javax.imageio.stream.MemoryCacheImageInputStream(new ByteArrayInputStream(file.getBytes()))){
            var readers=ImageIO.getImageReaders(input);if(!readers.hasNext())throw failure(422,"BUSINESS_VALIDATION");var reader=readers.next();
            try{reader.setInput(input,true,true);int w=reader.getWidth(0),h=reader.getHeight(0);String type=reader.getFormatName().toLowerCase(java.util.Locale.ROOT);if(w<1||h<1||w>8192||h>8192||(long)w*h>12000000||!(type.equals("png")&&file.getContentType().equals("image/png")||SetJpeg(type)&&file.getContentType().equals("image/jpeg")))throw failure(422,"BUSINESS_VALIDATION");
                var image=reader.read(0);var clean=new java.awt.image.BufferedImage(w,h,file.getContentType().equals("image/png")?java.awt.image.BufferedImage.TYPE_INT_ARGB:java.awt.image.BufferedImage.TYPE_INT_RGB);var g=clean.createGraphics();try{g.drawImage(image,0,0,null);}finally{g.dispose();}var bytes=new ByteArrayOutputStream();if(!ImageIO.write(clean,file.getContentType().equals("image/png")?"png":"jpg",bytes)||bytes.size()>2097152)throw failure(422,"BUSINESS_VALIDATION");return bytes.toByteArray();
            }finally{reader.dispose();}
        }catch(javax.imageio.IIOException malformed){throw failure(422,"BUSINESS_VALIDATION");}
    }
    private static boolean SetJpeg(String type){return type.equals("jpeg")||type.equals("jpg");}
}
